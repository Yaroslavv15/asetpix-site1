@echo off
chcp 65001 >nul
title Aset Pix
cd /d "%~dp0"
if not exist app.py goto nofiles

call :find
if defined PY goto run

echo.
echo На компьютере нет Python, без него сайт не запустится.
echo Установить его сейчас? Это бесплатно, нужен интернет.
echo Продолжая, вы принимаете условия Python и установщика Windows (winget).
echo.
echo   1 - установить
echo   2 - не нужно
choice /c 12 /n /m "Нажмите 1 или 2: "
if errorlevel 2 exit /b 1

where winget >nul 2>&1
if errorlevel 1 goto byhand
call winget install --id Python.Python.3.13 -e --source winget --scope user --accept-package-agreements --accept-source-agreements
call :find
if defined PY goto run

:byhand
echo.
echo Сам установить Python не смог. Сейчас откроется страница python.org:
echo скачайте Python, при установке отметьте "Add python.exe to PATH"
echo и снова запустите start.bat.
start "" https://www.python.org/downloads/
pause
exit /b 1

:run
if not exist .env if exist .env.example copy .env.example .env >nul
echo Проверяю библиотеки, в первый раз это займёт около минуты...
%PY% -m pip install --disable-pip-version-check -q -r requirements.txt
if errorlevel 1 goto nolibs
start "" /min cmd /c "timeout /t 3 /nobreak >nul & start http://localhost:5190/setup"
echo.
echo Сайт: http://localhost:5190
echo Не закрывайте это окно, пока смотрите сайт.
echo.
%PY% app.py
pause
exit /b

:nolibs
echo.
echo Библиотеки не скачались. Проверьте интернет и запустите start.bat ещё раз.
pause
exit /b 1

:nofiles
echo.
echo Рядом нет файлов сайта. Сначала распакуйте архив:
echo правой кнопкой по нему, "Извлечь всё". Потом запустите start.bat из новой папки.
pause
exit /b 1

rem ---- ищет Python 3.10 или новее: в PATH, через py и в обычных папках установки
:find
set "PY="
call :try python
call :try py -3
for %%v in (314 313 312 311 310) do call :try "%LocalAppData%\Programs\Python\Python%%v\python.exe"
for %%v in (314 313 312 311 310) do call :try "%ProgramFiles%\Python%%v\python.exe"
exit /b

:try
if defined PY exit /b
%* -c "import sys; sys.exit(sys.version_info < (3, 10))" >nul 2>&1
if not errorlevel 1 set PY=%*
exit /b
