"""Лендинг Aset Pix и его сервер заявок.

Отдаёт сайт из папки public. Форма -> POST /api/lead -> CRM и Meta (событие Lead через Conversions API).
Здесь ничего вписывать не нужно: все значения берутся из .env (на хостинге из переменных окружения), поля CRM из crm_fields.json.
Порядок настройки: ИНСТРУКЦИЯ.html.
"""
import hashlib
import json
import logging
import mimetypes
import os
import re
import threading
import time
import unicodedata
import uuid
from collections import defaultdict, deque
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import requests
from dotenv import load_dotenv
from flask import Flask, abort, jsonify, redirect, render_template, request, send_from_directory
from werkzeug.middleware.proxy_fix import ProxyFix

HERE = Path(__file__).resolve().parent
load_dotenv(HERE / ".env")
SITE = HERE / "public" if (HERE / "public").is_dir() else HERE.parent / "landing"
# в реестре Windows у .js бывает чужой тип, и браузер тогда не запускает скрипты
for kind, ending in (("text/javascript", ".js"), ("text/css", ".css"), ("image/webp", ".webp"), ("video/mp4", ".mp4")):
    mimetypes.add_type(kind, ending)

app = Flask(__name__, static_folder=None)
app.config["MAX_CONTENT_LENGTH"] = 32 * 1024
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
log = logging.getLogger("leads")

TIMEOUT = 8          # секунд ждём ответа CRM и Meta
LIMIT, WINDOW = 8, 600   # не больше 8 заявок с одного адреса за 10 минут


def env(name, default=""):
    return os.environ.get(name, default).strip()


def digits(name):
    """Номер пикселя или телефона без пробелов и знаков; пусто, если вписано что-то другое."""
    value = re.sub(r"[\s()+-]", "", env(name))
    return value if re.fullmatch(r"[0-9]{10,20}", value) else ""


def whatsapp():
    number = digits("WHATSAPP_NUMBER")
    return "7" + number[1:] if len(number) == 11 and number[0] == "8" else number


HOSTED = env("BEHIND_PROXY") == "1" or bool(env("VERCEL"))   # Vercel сам ставит переменную VERCEL
if HOSTED:   # хостинг передаёт настоящий адрес посетителя в X-Forwarded-For
    app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)


# ------------------------------------------------------------------ заявка из формы

def read_lead(form):
    """Поля формы, обрезанные и проверенные. Возвращает (заявка, список ошибок)."""
    def text(name, limit):
        return re.sub(r"\s+", " ", form.get(name, "")).strip()[:limit]

    lead = {
        "name": text("name", 100),
        "phone": "+" + re.sub(r"\D", "", form.get("phone", ""))[:15],
        "city": text("city", 100),
        "fbclid": text("fbclid", 500),
        "fbp": text("fbp", 200),
        "fbc": text("fbc", 600),
        "page": text("page", 500),
        "lead_id": text("lead_id", 80) or str(uuid.uuid4()),
    }
    errors = []
    if len(lead["name"]) < 2:
        errors.append("name")
    if not 11 <= len(lead["phone"]) <= 16:
        errors.append("phone")
    if not lead["city"]:
        errors.append("city")
    if form.get("consent") != "yes":
        errors.append("consent")
    return lead, errors


# ------------------------------------------------------------------ CRM

def fill(node, lead):
    """Подставляет данные заявки в {name}, {phone}... внутри crm_fields.json."""
    if isinstance(node, dict):
        return {key: fill(value, lead) for key, value in node.items()}
    if isinstance(node, list):
        return [fill(value, lead) for value in node]
    if isinstance(node, str):
        return re.sub(r"\{(\w+)\}", lambda m: str(lead.get(m[1], m[0])), node)
    return node


def crm_error(answer):
    """Некоторые CRM отвечают 200 и пишут ошибку внутри ответа."""
    try:
        body = answer.json()
    except ValueError:
        return ""
    return str(body["error"])[:120] if isinstance(body, dict) and body.get("error") else ""


def send_crm(lead):
    url = env("CRM_URL")
    if not url:
        return "off"
    fields = "crm_fields.json"
    if env("CRM_TYPE").lower() == "bitrix24":
        fields = "crm_fields.bitrix24.json"
        if "crm.lead.add" not in url:   # вписан сам вебхук, без названия действия
            url = url.rstrip("/") + "/crm.lead.add.json"
    headers = {}
    if env("CRM_API_KEY"):
        headers[env("CRM_KEY_HEADER", "Authorization")] = f'{env("CRM_KEY_PREFIX")} {env("CRM_API_KEY")}'.strip()
    try:
        body = fill(json.loads((HERE / fields).read_text(encoding="utf-8")), lead)
        answer = requests.post(url, json=body, headers=headers, timeout=TIMEOUT)
        problem = "" if answer.ok else f"HTTP {answer.status_code}"
        problem = problem or crm_error(answer)
    except (requests.RequestException, OSError, ValueError) as error:
        problem = type(error).__name__   # без текста ошибки: в нём может быть адрес с ключом
    if problem:
        log.error("CRM не приняла заявку %s: %s", lead["lead_id"], problem)
        return "failed"
    return "sent"


# ------------------------------------------------------------------ Meta

def sha(value):
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def plain(value):
    """Вид, который просит Meta перед шифрованием: строчные буквы, без пробелов и знаков."""
    value = unicodedata.normalize("NFC", value).lower()
    return "".join(c for c in value if c.isalnum())


def send_meta(lead, ip, agent, test_code=""):
    pixel, token = digits("META_PIXEL_ID"), env("META_ACCESS_TOKEN")
    if not (pixel and token):
        return "off"
    user = {
        "ph": [sha(lead["phone"].lstrip("+"))],
        "fn": [sha(plain(lead["name"].split(" ")[0]))],
        "ct": [sha(plain(lead["city"]))],
        "client_ip_address": ip,
        "client_user_agent": agent,
        "fbp": lead["fbp"],
        "fbc": lead["fbc"],
    }
    body = {
        "access_token": token,
        "data": [{
            "event_name": "Lead",
            "event_time": int(time.time()),
            "event_id": lead["lead_id"],   # тот же номер отправляет пиксель, поэтому Meta считает заявку один раз
            "action_source": "website",
            "event_source_url": lead["page"],
            "user_data": {key: value for key, value in user.items() if value},
        }],
    }
    if test_code:
        body["test_event_code"] = test_code
    try:
        answer = requests.post(f'https://graph.facebook.com/{env("META_API_VERSION", "v26.0")}/{pixel}/events', json=body, timeout=TIMEOUT)
        problem = "" if answer.ok else f"HTTP {answer.status_code}"
        if problem:
            try:
                details = answer.json().get("error", {})
                problem += f' код {details.get("code")}: {str(details.get("message"))[:160]}'
            except (ValueError, AttributeError):
                pass
    except requests.RequestException as error:
        problem = type(error).__name__
    if problem:
        log.error("Meta не приняла событие %s: %s", lead["lead_id"], problem.replace(token, "***"))
        return "failed"
    return "sent"


# ------------------------------------------------------------------ адреса сервера

seen = defaultdict(deque)
seen_lock = threading.Lock()


def too_many(ip):
    now = time.time()
    with seen_lock:
        for key in [k for k, times in seen.items() if times[-1] < now - WINDOW]:
            del seen[key]
        times = seen[ip]
        while times and times[0] < now - WINDOW:
            times.popleft()
        times.append(now)
        return len(times) > LIMIT


def own_site(origin):
    """Форма открыта на этом же сервере или на сайте из SITE_URL."""
    return origin.partition("://")[2] == request.host or origin in other_sites()


def other_sites():
    return {site.strip().rstrip("/") for site in env("SITE_URL").split(",") if site.strip()}


@app.after_request
def cors(answer):
    origin = request.headers.get("Origin", "")
    if origin in other_sites():
        answer.headers["Access-Control-Allow-Origin"] = origin
    answer.headers["Vary"] = "Origin"
    answer.headers["X-Content-Type-Options"] = "nosniff"
    answer.headers["Cache-Control"] = "no-store" if request.path in ("/api/lead", "/api/settings", "/setup", "/test") else "no-cache"
    return answer


def deliver(lead, ads, ip, agent, test_code=""):
    """CRM и Meta одновременно, чтобы одна не задерживала другую."""
    with ThreadPoolExecutor(max_workers=2) as pool:
        crm = pool.submit(send_crm, lead)
        meta = pool.submit(send_meta, lead, ip, agent, test_code) if ads else None
        return {"crm": crm.result(), "meta": meta.result() if meta else "no-consent"}


@app.post("/api/lead")
def new_lead():
    if not own_site(request.headers.get("Origin", "")):
        return jsonify(ok=False, error="origin"), 403
    ip = request.remote_addr or ""
    if too_many(ip):
        return jsonify(ok=False, error="limit"), 429
    lead, errors = read_lead(request.form)
    if errors:
        return jsonify(ok=False, error="fields", fields=errors), 400
    # в Meta уходит только то, на что человек нажал «Разрешить»
    result = deliver(lead, request.form.get("ads") == "yes", ip, request.headers.get("User-Agent", ""), env("META_TEST_CODE"))
    log.info("Заявка %s: CRM %s, Meta %s", lead["lead_id"], result["crm"], result["meta"])
    return jsonify(ok=result["crm"] != "failed", **result), 502 if result["crm"] == "failed" else 200


@app.get("/api/settings")
def settings():
    """Что сайт берёт из .env. Только то, что и так видят посетители: ключам здесь не место."""
    return jsonify(pixel=digits("META_PIXEL_ID"), whatsapp=whatsapp())


# ------------------------------------------------------------------ страница проверки, только на своём компьютере

def only_here():
    host = request.host.split(":")[0]
    if HOSTED or request.remote_addr != "127.0.0.1" or host not in ("localhost", "127.0.0.1"):
        abort(404)


@app.get("/setup")
def status():
    only_here()
    return render_template("status.html", pixel=digits("META_PIXEL_ID"), whatsapp=whatsapp(), have={
        **{key: bool(env(key)) for key in ("SITE_URL", "META_ACCESS_TOKEN", "META_TEST_CODE", "CRM_URL", "CRM_TYPE", "CRM_API_KEY")},
        "META_PIXEL_ID": bool(digits("META_PIXEL_ID")), "WHATSAPP_NUMBER": bool(whatsapp())})


@app.post("/test")
def test_lead():
    only_here()
    if request.headers.get("Origin") != request.host_url.rstrip("/"):
        abort(403)
    lead = {"name": "Тест Сайта", "phone": "+77000000000", "city": "Астана", "fbclid": "", "fbp": "", "fbc": "",
            "page": request.host_url, "lead_id": f"test-{uuid.uuid4()}"}
    # без тестового кода проверка попала бы в настоящую статистику рекламы
    code = env("META_TEST_CODE")
    result = deliver(lead, bool(code), request.remote_addr, request.headers.get("User-Agent", ""), code)
    if not code:
        result["meta"] = "no-test-code"
    return jsonify(result)


# ------------------------------------------------------------------ сам сайт (на Vercel файлы из public отдаёт сам Vercel)

@app.get("/")
def home():
    if (SITE / "index.html").is_file():
        return send_from_directory(SITE, "index.html")
    query = request.query_string.decode("latin-1")   # метка рекламы fbclid не должна потеряться
    return redirect("/index.html" + (f"?{query}" if query else ""), code=307)


@app.get("/<path:name>")
def site_file(name):
    if any(part.startswith((".", "_")) for part in name.replace("\\", "/").split("/")):
        abort(404)
    return send_from_directory(SITE, name)


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5190)
