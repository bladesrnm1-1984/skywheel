@echo off
rem Builds the Play Store bundle for Hearth. Run from this folder on your PC.
rem Needs: Android Studio (for the SDK), and keystore.properties pointing at your Hearth upload key.
cd /d "%~dp0"
if not exist keystore.properties (
  echo keystore.properties is missing. See BUILD-NOTE.md, "Android signing", to create your upload key.
  pause
  exit /b 1
)
call gradlew.bat clean bundleRelease
if errorlevel 1 ( echo Build failed. & pause & exit /b 1 )
echo.
echo Done: app\build\outputs\bundle\release\app-release.aab
echo Upload that file in Play Console. Remember to bump versionCode in app\build.gradle next time.
pause
