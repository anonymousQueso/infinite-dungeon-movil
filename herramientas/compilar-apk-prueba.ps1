# Compila un APK de prueba (sin Gradle) con las herramientas del SDK de Android ya instaladas.
# Sirve para probar en un telefono o emulador. Para Play Store usa el AAB que genera Android Studio.
param([switch]$Instalar)
$ErrorActionPreference = 'Stop'
$sdk = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { "$env:LOCALAPPDATA\Android\Sdk" }
$bt = (Get-ChildItem "$sdk\build-tools" -Directory | Sort-Object { [version]($_.Name -replace '[^\d.].*') } | Select-Object -Last 1).FullName
$plat = (Get-ChildItem "$sdk\platforms" -Directory | Sort-Object { [double]($_.Name -replace 'android-') } | Select-Object -Last 1).FullName
$env:JAVA_HOME = "$env:ProgramFiles\Android\Android Studio\jbr"; $jb = "$env:JAVA_HOME\bin"
$raiz = Split-Path $PSScriptRoot; $src = "$raiz\android\app\src\main"
$tmp = Join-Path $env:TEMP 'infinite-dungeon-apk'
if (Test-Path $tmp) { Remove-Item $tmp -Recurse -Force }
New-Item -ItemType Directory "$tmp\gen", "$tmp\cls", "$tmp\dex" | Out-Null
function Assert-Ok([string]$paso) { if ($LASTEXITCODE -ne 0) { throw "Ha fallado: $paso" } }

& "$bt\aapt2.exe" compile --dir "$src\res" -o "$tmp\res.zip"; Assert-Ok 'recursos'
# Gradle no admite el paquete dentro del manifiesto y aapt2 lo exige: se agrega solo en la copia.
$man = [IO.File]::ReadAllText("$src\AndroidManifest.xml").Replace('<manifest ', '<manifest package="com.infinitedungeon.roguelike" ')
[IO.File]::WriteAllText("$tmp\AndroidManifest.xml", $man, (New-Object Text.UTF8Encoding($false)))
& "$bt\aapt2.exe" link -o "$tmp\base.apk" -I "$plat\android.jar" --manifest "$tmp\AndroidManifest.xml" -A "$raiz\web" --java "$tmp\gen" --min-sdk-version 26 --target-sdk-version 36 --version-code 1 --version-name 1.0.0 --rename-manifest-package com.infinitedungeon.roguelike.prueba --debug-mode --auto-add-overlay "$tmp\res.zip" --custom-package com.infinitedungeon.roguelike; Assert-Ok 'empaquetado'
$java = Get-ChildItem "$src\java", "$tmp\gen" -Recurse -Filter *.java | ForEach-Object FullName
& "$jb\javac.exe" -nowarn -encoding UTF-8 --release 11 -cp "$plat\android.jar" -d "$tmp\cls" $java; Assert-Ok 'javac'
$cls = Get-ChildItem "$tmp\cls" -Recurse -Filter *.class | ForEach-Object FullName
& "$jb\java.exe" -cp "$bt\lib\d8.jar" com.android.tools.r8.D8 --min-api 26 --lib "$plat\android.jar" --output "$tmp\dex" $cls; Assert-Ok 'd8'
Push-Location "$tmp\dex"; & "$jb\jar.exe" uf "$tmp\base.apk" classes.dex; Pop-Location; Assert-Ok 'dex'
& "$bt\zipalign.exe" -f -p 4 "$tmp\base.apk" "$tmp\alineado.apk"; Assert-Ok 'zipalign'
# Firma de depuracion: solo para pruebas, no vale para publicar.
$ks = "$env:LOCALAPPDATA\Temp\infinite-dungeon-prueba.keystore"
if (-not (Test-Path $ks)) { & "$jb\keytool.exe" -genkeypair -keystore $ks -storepass android -keypass android -alias prueba -keyalg RSA -keysize 2048 -validity 10000 -dname 'CN=Prueba'; Assert-Ok 'clave de prueba' }
New-Item -ItemType Directory -Force "$raiz\compilado" | Out-Null; $apk = "$raiz\compilado\InfiniteDungeon-prueba.apk"
& "$jb\java.exe" -jar "$bt\lib\apksigner.jar" sign --ks $ks --ks-pass pass:android --out $apk "$tmp\alineado.apk"; Assert-Ok 'firma'
Remove-Item "$apk.idsig" -ErrorAction Ignore
Write-Host "APK de prueba: $apk ($([math]::Round((Get-Item $apk).Length / 1KB)) KB)"
if ($Instalar) { & "$sdk\platform-tools\adb.exe" install -r $apk; Assert-Ok 'instalacion'; & "$sdk\platform-tools\adb.exe" shell am start -n com.infinitedungeon.roguelike.prueba/com.infinitedungeon.roguelike.MainActivity }