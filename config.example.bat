@echo off
rem Copy this file to config.bat and edit the values. run.bat loads config.bat automatically.
rem config.bat is never needed if MySQL runs locally with user "root" and an empty password.

set SP_DB_URL=jdbc:mysql://localhost:3306/smart_performance
set SP_DB_USER=root
set SP_DB_PASSWORD=your-mysql-password

rem Optional: change the port, or set SP_HOST=0.0.0.0 to open the app to other computers on your network.
rem set SP_PORT=8787
rem set SP_HOST=0.0.0.0
