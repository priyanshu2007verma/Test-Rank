<#
.SYNOPSIS
    TestRank V2 - Safe Neon Staging Schema Verification Script
.DESCRIPTION
    STRICTLY READ-ONLY. Connects to project 'testrank-staging' (branch 'staging').
    Validates URL format, ensures neondb database, queries connected database
    to verify current_database() and Alembic revision f4b2819c3e10, and runs
    'alembic check' against PostgreSQL to detect schema drift without modifying anything.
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

function Invoke-NativeCommand {
    param(
        [Parameter(Mandatory = $true)]
        [string]$FilePath,
        [Parameter(Mandatory = $false)]
        [string]$Arguments = "",
        [Parameter(Mandatory = $false)]
        [string]$WorkingDirectory = "",
        [Parameter(Mandatory = $false)]
        [int]$TimeoutSeconds = 120
    )

    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = $FilePath
    $psi.Arguments = $Arguments
    if ($WorkingDirectory) {
        $psi.WorkingDirectory = $WorkingDirectory
    }
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError = $true
    $psi.UseShellExecute = $false
    $psi.CreateNoWindow = $true

    $proc = New-Object System.Diagnostics.Process
    $proc.StartInfo = $psi

    [void]$proc.Start()

    # Draining streams concurrently via async tasks prevents pipe-buffer deadlocks
    $stdoutTask = $proc.StandardOutput.ReadToEndAsync()
    $stderrTask = $proc.StandardError.ReadToEndAsync()

    $timeoutMs = $TimeoutSeconds * 1000
    $completed = $proc.WaitForExit($timeoutMs)

    if (-not $completed) {
        try {
            $proc.Kill()
        } catch {}
        $proc.WaitForExit()

        $partialOut = if ($stdoutTask.IsCompleted) { $stdoutTask.Result } else { "" }
        $partialErr = if ($stderrTask.IsCompleted) { $stderrTask.Result } else { "" }

        return [PSCustomObject]@{
            ExitCode = -999
            StdOut   = $partialOut
            StdErr   = $partialErr
            TimedOut = $true
        }
    }

    # Ensure background stream tasks have completed flushing
    [System.Threading.Tasks.Task]::WaitAll(@($stdoutTask, $stderrTask))

    return [PSCustomObject]@{
        ExitCode = $proc.ExitCode
        StdOut   = $stdoutTask.Result
        StdErr   = $stderrTask.Result
        TimedOut = $false
    }
}

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "  TestRank V2: Neon Staging Schema Verification (READ-ONLY) " -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan

# 2. Branch Identity Advisory
Write-Warning @"
BRANCH IDENTITY ADVISORY:
You MUST inspect the Neon Web Console to verify:
  1. Project: 'testrank-staging'
  2. Branch:  'staging' (NOT 'production' or other branches)
  3. Endpoint: 'Direct connection' (must NOT contain '-pooler')
"@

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

    # Parse URI directly using standard System.Uri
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

    # Gate D: Database path structure (must be exactly '/neondb')
    if ($uri.Segments.Count -ne 2) {
        throw "Connection string path is malformed: contains unexpected path segments."
    }
    if ($actualDb -ne "neondb") {
        throw "Target database is '$actualDb'. Verification requires exactly 'neondb'."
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

    # Gate G: Reject Railway, localhost, and internal/private IPs
    if ($actualHost -like "*railway.app*" -or $actualHost -like "*railway.internal*" -or $actualHost -eq "localhost" -or $actualHost -eq "127.0.0.1") {
        throw "SECURITY VIOLATION: Target points to Railway or localhost! Execution halted."
    }

    # Gate H: Require exact Neon domain
    if (-not $actualHost.EndsWith(".neon.tech")) {
        throw "Target host '$actualHost' does not end with '.neon.tech'."
    }

    # Gate I: Strictly reject Neon connection poolers (requires direct endpoints)
    if ($actualHost -like "*-pooler.*") {
        throw "Host '$actualHost' is a connection pooler (-pooler). Verification requires the direct Neon endpoint."
    }

    # 4. Display ONLY verified target parameters (zero credential exposure)
    $displayPort = if ($uri.Port -eq -1) { "5432 (default)" } else { "$($uri.Port)" }

    Write-Host "`nTarget Connection Parameters Extracted:" -ForegroundColor Green
    Write-Host "  Target Host:     $actualHost" -ForegroundColor Yellow
    Write-Host "  Target Database: $actualDb" -ForegroundColor Yellow
    Write-Host "  Target Port:     $displayPort" -ForegroundColor Yellow
    Write-Host "  Target Driver:   postgresql+asyncpg (Alembic auto-normalized)" -ForegroundColor Yellow

    # Gate J: Visual comparison confirmation against Neon Console
    Write-Host "`n============================================================" -ForegroundColor Cyan
    Write-Host "Please visually verify the Target Host above against the" -ForegroundColor Cyan
    Write-Host "Direct Connection hostname for branch 'staging' in Neon Console." -ForegroundColor Cyan
    Write-Host "============================================================" -ForegroundColor Cyan

    $confirmation = Read-Host "Does this host match the Neon 'staging' branch? Type 'yes' to proceed"
    if ($confirmation -ne "yes") {
        throw "Verification cancelled: Target host was not confirmed by user."
    }

    # Gate K: Final pre-verification confirmation
    $finalConfirm = Read-Host "`nType 'yes' to run read-only schema verification against this verified target"
    if ($finalConfirm -ne "yes") {
        throw "Verification cancelled by user before execution."
    }

    # 5. Set session environment variable
    $env:DATABASE_URL = $rawUrl

    # 6. Pre-flight check: Query active database name & Alembic version from PostgreSQL
    Write-Host "`n[1/2] Connecting to PostgreSQL to verify database name & revision..." -ForegroundColor Cyan
    $precheckRes = Invoke-NativeCommand -FilePath $pythonExe -Arguments "-m app.verify_schema" -WorkingDirectory $backendDir

    if ($precheckRes.ExitCode -ne 0) {
        $errDetail = if (-not [string]::IsNullOrWhiteSpace($precheckRes.StdErr)) { $precheckRes.StdErr.Trim() } else { $precheckRes.StdOut.Trim() }
        throw "PRE-FLIGHT DATABASE CHECK FAILED (exit code $($precheckRes.ExitCode)):`n$errDetail"
    }

    if (-not [string]::IsNullOrWhiteSpace($precheckRes.StdOut)) {
        Write-Host $precheckRes.StdOut.Trim() -ForegroundColor Green
    }

    # 7. Execute 'alembic check' against PostgreSQL target
    Write-Host "`n[2/2] Running 'alembic check' against staging PostgreSQL..." -ForegroundColor Cyan
    $alembicRes = Invoke-NativeCommand -FilePath $pythonExe -Arguments "-m alembic check" -WorkingDirectory $backendDir

    Write-Host "`nAlembic Check Process Completed (Exit Code: $($alembicRes.ExitCode))" -ForegroundColor Cyan

    $stdoutText = if (-not [string]::IsNullOrWhiteSpace($alembicRes.StdOut)) { $alembicRes.StdOut.Trim() } else { "" }
    $stderrText = if (-not [string]::IsNullOrWhiteSpace($alembicRes.StdErr)) { $alembicRes.StdErr.Trim() } else { "" }

    if ($stdoutText) {
        Write-Host "`n--- Standard Output ---`n$stdoutText"
    }
    if ($stderrText) {
        Write-Host "`n--- Standard Error / Diagnostics ---`n$stderrText"
    }

    # 8. Evaluate check result
    if ($alembicRes.TimedOut) {
        Write-Host "`n============================================================" -ForegroundColor Red
        Write-Host "TIMEOUT ERROR: 'alembic check' process timed out after 120 seconds." -ForegroundColor Red
        Write-Host "The child process was terminated to prevent hanging." -ForegroundColor Red
        Write-Host "============================================================" -ForegroundColor Red
        throw "Process execution timed out after 120 seconds."
    } elseif ($alembicRes.ExitCode -eq 0) {
        Write-Host "`n============================================================" -ForegroundColor Green
        Write-Host "SUCCESS: Schema is 100% in sync with SQLAlchemy models (no drift)." -ForegroundColor Green
        Write-Host "Target: $actualHost / $actualDb @ f4b2819c3e10" -ForegroundColor Green
        Write-Host "============================================================" -ForegroundColor Green
    } else {
        # Check if output contains recognized Alembic drift diagnostics in stdout or stderr
        $combinedOutput = "$stdoutText`n$stderrText"
        $hasDriftDiagnostic = (
            $combinedOutput -like "*New upgrade operations detected*" -or
            $combinedOutput -like "*Target database is not up to date*" -or
            $combinedOutput -like "*FAILED: Target database is not up to date*" -or
            $combinedOutput -like "*FAILED: New upgrade operations detected*"
        )

        Write-Host "`n============================================================" -ForegroundColor Yellow
        if ($hasDriftDiagnostic) {
            Write-Host "SCHEMA DRIFT DETECTED: 'alembic check' detected schema differences (exit code $($alembicRes.ExitCode))." -ForegroundColor Yellow
        } else {
            Write-Host "ALEMBIC CHECK FAILED: Execution failed with exit code $($alembicRes.ExitCode)." -ForegroundColor Yellow
        }
        Write-Host "Review the diagnostic output above for details." -ForegroundColor Yellow
        Write-Host "============================================================" -ForegroundColor Yellow
    }

} catch {
    $failed = $true
    $failureRecord = $_
} finally {
    # 9. Guaranteed cleanup of sensitive session state
    if ($env:DATABASE_URL) {
        Remove-Item Env:\DATABASE_URL -ErrorAction SilentlyContinue
    }
    if ($bstr -ne [System.IntPtr]::Zero) {
        [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
        $bstr = [System.IntPtr]::Zero
    }
    $rawUrl = $null
    Write-Host "`n[Session] DATABASE_URL and in-memory connection variables cleared." -ForegroundColor Gray

    if ($failed) {
        [Console]::Error.WriteLine("`nVERIFICATION FAILED: $($failureRecord.Exception.Message)")
        if ($host.Name -notlike "*Interactive*") {
            exit 1
        } else {
            $host.SetShouldExit(1)
        }
    }
}
