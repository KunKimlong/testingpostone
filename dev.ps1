# Starts the backend and the dashboard, each in its own window.
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

function Test-Jdk21([string]$javaHome) {
    if (-not $javaHome -or -not (Test-Path "$javaHome\bin\java.exe")) { return $false }
    $release = "$javaHome\release"
    if (-not (Test-Path $release)) { return $false }
    $line = Select-String -Path $release -Pattern '^JAVA_VERSION="(\d+)' | Select-Object -First 1
    return $line -and ([int]$line.Matches[0].Groups[1].Value -ge 21)
}

$javaHome = $env:JAVA_HOME
if (-not (Test-Jdk21 $javaHome)) {
    $javaHome = Get-ChildItem "$env:USERPROFILE\.jdks" -Directory -ErrorAction SilentlyContinue |
        Where-Object { Test-Jdk21 $_.FullName } |
        Sort-Object Name -Descending |
        Select-Object -First 1 -ExpandProperty FullName
}
if (-not $javaHome) {
    Write-Host "No JDK 21 or newer found. Install one and set JAVA_HOME." -ForegroundColor Red
    exit 1
}
Write-Host "Using JDK: $javaHome"

if (-not (Test-Path "$root\frontend\node_modules")) {
    Write-Host "Installing frontend dependencies..."
    Push-Location "$root\frontend"
    npm install
    Pop-Location
}

$backend = "`$env:JAVA_HOME = '$javaHome'; Set-Location '$root\backend'; .\mvnw.cmd spring-boot:run"
$frontend = "Set-Location '$root\frontend'; npm run dev"
Start-Process powershell -ArgumentList "-NoExit", "-Command", $backend
Start-Process powershell -ArgumentList "-NoExit", "-Command", $frontend

Write-Host "Backend:   http://localhost:8085"
Write-Host "Dashboard: http://localhost:3210"
