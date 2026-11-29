@echo off
rem Run ONCE. Creates Hearth's Play upload key and a keystore.properties for you to fill in.
rem Keep the .jks file and its password safe (password manager + a backup copy). You need them for every update.
setlocal
cd /d "%~dp0"
set "KT=%ProgramFiles%\Android\Android Studio\jbr\bin\keytool.exe"
if not exist "%KT%" ( echo Install Android Studio first. & pause & exit /b 1 )
set "KEY=%USERPROFILE%\keys\hearth-upload.jks"
if exist "%KEY%" ( echo %KEY% already exists. Not making a new one. & goto props )
if not exist "%USERPROFILE%\keys" mkdir "%USERPROFILE%\keys"
echo You'll be asked for a password (typed twice, nothing shows while you type) and your name.
echo Use the SAME password when it asks for the key password, or just press Enter there.
"%KT%" -genkeypair -v -keystore "%KEY%" -alias hearth -keyalg RSA -keysize 2048 -validity 10000
if errorlevel 1 ( echo Key was not created. & pause & exit /b 1 )

:props
if exist keystore.properties ( echo keystore.properties already exists. & pause & exit /b 0 )
set "K=%KEY:\=/%"
> keystore.properties echo storeFile=%K%
>> keystore.properties echo storePassword=TYPE_YOUR_PASSWORD_HERE
>> keystore.properties echo keyAlias=hearth
>> keystore.properties echo keyPassword=TYPE_YOUR_PASSWORD_HERE
echo.
echo Now Notepad will open keystore.properties. Replace both TYPE_YOUR_PASSWORD_HERE with your password, save, close.
notepad keystore.properties
pause
