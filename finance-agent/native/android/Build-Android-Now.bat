@echo off
rem Builds the Play Store bundle for Hearth. Double-click it, or run it from this folder.
rem Needs: Android Studio installed, and keystore.properties (run Make-Upload-Key.bat once first).
setlocal
cd /d "%~dp0"

rem Use Android Studio's built-in Java if JAVA_HOME isn't set.
if not defined JAVA_HOME if exist "%ProgramFiles%\Android\Android Studio\jbr\bin\java.exe" set "JAVA_HOME=%ProgramFiles%\Android\Android Studio\jbr"
if not defined JAVA_HOME (
  echo Could not find Java. Install Android Studio from developer.android.com/studio, then run this again.
  pause & exit /b 1
)

rem Point Gradle at the Android SDK that Android Studio installed.
if not exist local.properties if exist "%LOCALAPPDATA%\Android\Sdk" (
  powershell -NoProfile -Command "$p = ($env:LOCALAPPDATA + '\Android\Sdk') -replace '\\','\\'; Set-Content -Encoding ascii local.properties ('sdk.dir=' + $p)"
)
if not exist local.properties (
  echo Could not find the Android SDK. Open this folder once in Android Studio so it can install it, then run this again.
  pause & exit /b 1
)

if not exist keystore.properties (
  echo keystore.properties is missing. Run Make-Upload-Key.bat first.
  pause & exit /b 1
)

call gradlew.bat assembleRelease bundleRelease
if errorlevel 1 ( echo. & echo Build failed. Copy the red error text above and send it to Claude. & pause & exit /b 1 )
echo.
echo Done.
echo   For your phone:  %~dp0app\build\outputs\apk\release\app-release.apk
echo   For Play:        %~dp0app\build\outputs\bundle\release\app-release.aab
echo Copy the .apk to your phone and tap it to install. Bump versionCode in app\build.gradle before the next release.
explorer "%~dp0app\build\outputs\apk\release"
pause
