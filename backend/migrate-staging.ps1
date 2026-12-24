<#
.SYNOPSIS
    TestRank V2 - Hardened Neon Staging Migration Script (Static Verified)
.DESCRIPTION
    STRICTLY FOR STAGING. Connects to project 'testrank-staging' (branch 'staging').
    Enforces strict URI structure (scheme, userinfo, host, port, path, query, fragment),
    validates direct non-pooled endpoint, executes Alembic migrations, deterministically
    asserts head revision 'f4b2819c3e10', and cleanly unbinds environment state in finally
    with reliable non-zero exit on failure.
#>

[CmdletBinding()]
param()

$ErrorActionPreference = "Stop"

$backendDir = "C:\Users\ADMIN\.gemini\antigravity\scratch\TestRank-V2\backend"
Set-Location -LiteralPath $backendDir

# 1. Locate and verify backend virtual environment
$pythonExe = Join-Path $backendDir ".venv\Scripts\python.exe"
if (-not (Test-Path -LiteralPath $pythonExe)) {
    [Console]::Error.WriteLine("ERROR: Virtual environment Python executable not found at: $pythonExe")
    exit 1
}

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "  TestRank V2: Neon Staging Database Migration Preflight   " -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan

# 2. Branch Identity Advisory & Target Inputs
Write-Warning @"
BRANCH IDENTITY ADVISORY:
You MUST inspect the Neon Web Console to verify:
  1. Project: 'testrank-staging'
  2. Branch:  'staging' (NOT 'production' or other branches)
  3. Endpoint: 'Direct connection' (must NOT contain '-pooler')
"@

$expectedDbInput = (Read-Host "Enter expected database name [default: neondb]").Trim().ToLowerInvariant()
$expectedDb = if ([string]::IsNullOrWhiteSpace($expectedDbInput)) { "neondb" } else { $expectedDbInput }

# 3. Securely prompt for the Direct Neon connection string
Write-Host "`nEnter Direct Neon Connection String for 'staging' (input is masked):" -ForegroundColor Cyan
$secureUrl = Read-Host -Prompt "Connection String" -AsSecureString

$bstr = [System.IntPtr]::Zero
$rawUrl = $null
$failed = $false
$failureRecord = $null

try {
    # Marshal secure string into temporary managed string using PtrToStringBSTR
    $bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureUrl)
    $rawUrl = [System.Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
    
    # Dispose SecureString instance promptly
    if ($secureUrl -is [System.IDisposable]) {
        $secureUrl.Dispose()
    }

    # Parse URI directly using standard System.Uri without converting scheme to http
    $uri = [System.Uri]$rawUrl

    # Gate 0: Scheme validation (must be postgresql, postgres, or postgresql+asyncpg)
    $allowedSchemes = @("postgresql", "postgres", "postgresql+asyncpg")
    if ($allowedSchemes -notcontains $uri.Scheme.ToLowerInvariant()) {
        throw "Connection string has invalid scheme '$($uri.Scheme)'. Expected 'postgresql://', 'postgres://', or 'postgresql+asyncpg://'."
    }

    $actualHost = $uri.Host.ToLowerInvariant()
    $actualDb   = $uri.AbsolutePath.TrimStart('/').ToLowerInvariant()

    # --- STRICT STATIC URL STRUCTURE VALIDATION ---

    # Gate A: Empty host or database
    if ([string]::IsNullOrWhiteSpace($actualHost) -or [string]::IsNullOrWhiteSpace($actualDb)) {
        throw "Connection string is malformed: missing host or database."
    }

    # Gate B: User information (must include credentials)
    if ([string]::IsNullOrWhiteSpace($uri.UserInfo)) {
        throw "Connection string is missing user credentials."
    }

    # Gate C: Port validation (must be unspecified or standard PostgreSQL 5432)
    if ($uri.Port -ne -1 -and $uri.Port -ne 5432) {
        throw "Unexpected port '$($uri.Port)'. Expected standard port 5432."
    }

    # Gate D: Database path structure (must be exactly '/<dbname>')
    if ($uri.Segments.Count -ne 2) {
        throw "Connection string path is malformed: contains unexpected path segments."
    }

    # Gate E: Reject URL fragments
    if (-not [string]::IsNullOrEmpty($uri.Fragment)) {
        throw "Connection string contains an illegal URL fragment."
    }

    # Gate F: Allowed query parameters (explicit parsing; reject duplicate/unknown parameters)
    if (-not [string]::IsNullOrEmpty($uri.Query)) {
        $queryString = $uri.Query.TrimStart('?')
        $pairs = $queryString -split '&'
        $seenKeys = [System.Collections.Generic.HashSet[string]]::new([System.StringComparer]::OrdinalIgnoreCase)
        $allowedKeys = @("sslmode", "ssl", "channel_binding")

        foreach ($pair in $pairs) {
            if ([string]::IsNullOrWhiteSpace($pair)) {
                throw "Connection string contains an empty query parameter segment."
            }
            $parts = $pair -split '=', 2
            if ($parts.Length -ne 2) {
                throw "Connection string contains malformed query parameter '$pair' (missing value)."
            }
            $key = $parts[0].ToLowerInvariant()
            $val = $parts[1].ToLowerInvariant()

            if (-not $seenKeys.Add($key)) {
                throw "Connection string contains duplicate query parameter '$key'."
            }
            if ($allowedKeys -notcontains $key) {
                throw "Connection string contains unapproved query parameter '$key'. Only SSL parameters are permitted."
            }
            if ($key -in @("sslmode", "ssl") -and $val -ne "require") {
                throw "Parameter '$key' must have value 'require'."
            }
            if ($key -eq "channel_binding" -and $val -notin @("require", "prefer")) {
                throw "Parameter 'channel_binding' must have value 'require' or 'prefer'."
            }
        }
    }

    # Gate G: Reject Railway, localhost, and internal names
    if ($actualHost -like "*railway.app*" -or $actualHost -like "*railway.internal*" -or $actualHost -eq "localhost" -or $actualHost -eq "127.0.0.1") {
        throw "SECURITY VIOLATION: Target points to Railway or localhost! Execution halted."
    }

    # Gate H: Require exact Neon domain
    if (-not $actualHost.EndsWith(".neon.tech")) {
        throw "Target host '$actualHost' does not end with '.neon.tech'."
    }

    # Gate I: Strictly reject Neon connection poolers (DDL requires direct endpoints)
    if ($actualHost -like "*-pooler.*") {
        throw "Host '$actualHost' is a connection pooler (-pooler). Migrations require the direct Neon endpoint."
    }

    # Gate J: Database exact match with operator input
    if ($actualDb -ne $expectedDb) {
        throw "Connection string database '$actualDb' does not match expected database '$expectedDb'."
    }

    # 4. Display ONLY verified target parameters (zero credential exposure)
    $displayPort = if ($uri.Port -eq -1) { "5432 (default)" } else { "$($uri.Port)" }

    Write-Host "`nTarget Connection Parameters Extracted:" -ForegroundColor Green
    Write-Host "  Target Host:     $actualHost" -ForegroundColor Yellow
    Write-Host "  Target Database: $actualDb" -ForegroundColor Yellow
    Write-Host "  Target Port:     $displayPort" -ForegroundColor Yellow
    Write-Host "  Target Driver:   postgresql+asyncpg (Alembic auto-normalized)" -ForegroundColor Yellow

    # Gate K: Visual comparison confirmation against Neon Console
    Write-Host "`n============================================================" -ForegroundColor Cyan
    Write-Host "Please visually verify the Target Host above against the" -ForegroundColor Cyan
    Write-Host "Direct Connection hostname for branch 'staging' in Neon Console." -ForegroundColor Cyan
    Write-Host "============================================================" -ForegroundColor Cyan

    $confirmation = Read-Host "Does this host match the Neon 'staging' branch? Type 'yes' to proceed"
    if ($confirmation -ne "yes") {
        throw "Migration cancelled: Target host was not confirmed by user."
    }

    # Gate L: Mandatory final execution confirmation
    $finalConfirm = Read-Host "`nType 'yes' to apply Alembic migrations to this verified staging target"
    if ($finalConfirm -ne "yes") {
        throw "Migration cancelled by user before execution."
    }

    # 5. Set session environment variable and execute migration
    $env:DATABASE_URL = $rawUrl

    Write-Host "`n[1/2] Executing: alembic upgrade head..." -ForegroundColor Cyan
    & $pythonExe -m alembic upgrade head
    if ($LASTEXITCODE -ne 0) {
        throw "Alembic upgrade head exited with code $LASTEXITCODE."
    }

    # 6. Verify Alembic current revision (STRICT SINGLE REVISION PARSER)
    Write-Host "`n[2/2] Verifying post-migration revision..." -ForegroundColor Cyan
    $currentRaw = (& $pythonExe -m alembic current 2>&1)
    if ($LASTEXITCODE -ne 0) {
        throw "'alembic current' exited with code $LASTEXITCODE."
    }

    $currentOutput = ($currentRaw | Out-String).Trim()
    Write-Host "Alembic Output:`n$currentOutput"

    # Extract all 12-character hex revision tokens
    $foundRevisions = @()
    foreach ($match in [System.Text.RegularExpressions.Regex]::Matches($currentOutput, "\b[0-9a-f]{12}\b")) {
        $foundRevisions += $match.Value
    }
    $uniqueRevisions = @($foundRevisions | Select-Object -Unique)

    $expectedRevision = "f4b2819c3e10"

    # Enforce exactly one unique revision matching the expected head
    if ($uniqueRevisions.Count -eq 0) {
        throw "No revision ID detected in 'alembic current' output."
    }
    if ($uniqueRevisions.Count -gt 1) {
        throw "Multiple revisions detected ($($uniqueRevisions -join ', ')). Database is in an ambiguous state."
    }
    if ($uniqueRevisions[0] -ne $expectedRevision) {
        throw "Revision mismatch! Expected '$expectedRevision', but found '$($uniqueRevisions[0])'."
    }

    Write-Host "`n============================================================" -ForegroundColor Green
    Write-Host "SUCCESS: Alembic revision verified at head revision $expectedRevision" -ForegroundColor Green
    Write-Host "============================================================" -ForegroundColor Green

} catch {
    $failed = $true
    $failureRecord = $_
} finally {
    # 7. Guaranteed cleanup of sensitive session state
    if ($env:DATABASE_URL) {
        Remove-Item Env:\DATABASE_URL -ErrorAction SilentlyContinue
    }
    if ($bstr -ne [System.IntPtr]::Zero) {
        [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
        $bstr = [System.IntPtr]::Zero
    }
    $rawUrl = $null
    $normalizedUrl = $null
    Write-Host "`n[Session] DATABASE_URL and in-memory connection variables cleared." -ForegroundColor Gray

    if ($failed) {
        [Console]::Error.WriteLine("`nEXECUTION FAILED: $($failureRecord.Exception.Message)")
        if ($host.Name -notlike "*Interactive*") {
            exit 1
        } else {
            $host.SetShouldExit(1)
        }
    }
}
