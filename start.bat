@echo off
rem Starts the server and the web app in hidden windows; stop.bat ends both.
rem Everything is found from where this file lies, so the folder may have any name.
cd /d "%~dp0"
powershell -NoProfile -Command "Start-Process cmd -ArgumentList '/c pnpm --filter app run server:dev' -WindowStyle Hidden"
powershell -NoProfile -Command "Start-Process cmd -ArgumentList '/c pnpm --filter app web' -WindowStyle Hidden"
