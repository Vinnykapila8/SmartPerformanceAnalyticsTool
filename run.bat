@echo off
cd /d "%~dp0"
if exist "config.bat" call "config.bat"
if not defined SP_PORT set SP_PORT=8787
if not exist "backend\lib\*.jar" (
  echo MySQL Connector/J was not found.
  echo Place the Connector/J JAR in backend\lib and try again.
  pause
  exit /b 1
)
if not exist "backend\out" mkdir "backend\out"
echo Compiling Java backend...
javac -cp "backend\lib\*" -d backend\out backend\src\*.java
if errorlevel 1 (
  echo Compilation failed. Please ensure Java JDK is installed and PATH is configured.
  pause
  exit /b 1
)
echo Starting Smart Performance Analytics...
start "" cmd /c "timeout /t 3 /nobreak >nul & start http://localhost:%SP_PORT%"
java -cp "backend\out;backend\lib\*" SmartPerformanceServer
pause
