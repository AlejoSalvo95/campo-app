param(
  [string]$Architectures = 'arm64-v8a,armeabi-v7a'
)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$toolsRoot = Join-Path $projectRoot '.local-build'
$java = Get-ChildItem (Join-Path $toolsRoot 'java') -Directory | Select-Object -First 1
if (!$java) { throw 'Falta Java en .local-build/java.' }
$env:JAVA_HOME = $java.FullName
$env:ANDROID_HOME = Join-Path $toolsRoot 'android-sdk'
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
$env:GRADLE_USER_HOME = Join-Path $toolsRoot 'gradle'
$env:Path = "$(Join-Path $PSScriptRoot 'node_modules/node/bin');$env:JAVA_HOME\bin;$env:ANDROID_HOME\platform-tools;$env:Path"
$env:CI = '1'
$env:NODE_ENV = 'production'

Push-Location $PSScriptRoot
try {
  & node node_modules/expo/bin/cli prebuild --platform android --no-install
  if ($LASTEXITCODE -ne 0) { throw 'Falló la generación del proyecto Android.' }
  Push-Location android
  try {
    # APK de presentación: incluye JS y recursos; usa la firma de prueba generada por Expo.
    & .\gradlew.bat assembleRelease "-PreactNativeArchitectures=$Architectures" '-Pandroid.enableMinifyInReleaseBuilds=false' --max-workers=2 --console=plain
    if ($LASTEXITCODE -ne 0) { throw 'Falló la compilación del APK.' }
  } finally { Pop-Location }
  $outputDir = Join-Path $projectRoot 'artifacts'
  New-Item -ItemType Directory -Force $outputDir | Out-Null
  $outputFile = Join-Path $outputDir 'AppCampo-demo.apk'
  Copy-Item -LiteralPath 'android/app/build/outputs/apk/release/app-release.apk' -Destination $outputFile -Force
  Write-Output "APK generado: $outputFile"
} finally { Pop-Location }
