param([Parameter(Mandatory)][ValidatePattern('^\d+\.\d+\.\d+$')][string]$Version)
$ErrorActionPreference='Stop'
$api='https://api.github.com/repos/LiGWen/leenflow'
$release=Invoke-RestMethod "$api/releases/tags/v$Version" -TimeoutSec 30
if ($release.draft -or $release.prerelease -or $release.assets.Count -ne 4 -or $release.tag_name -ne "v$Version") { throw 'Unexpected release status' }
$checks=$release.assets | Where-Object name -eq SHA256SUMS.txt
$http=[System.Net.WebClient]::new()
try { $bytes=$http.DownloadData($checks.browser_download_url) } finally { $http.Dispose() }
$sha=[Security.Cryptography.SHA256]::Create()
try { $digest=[BitConverter]::ToString($sha.ComputeHash($bytes)).Replace('-','').ToLowerInvariant() } finally { $sha.Dispose() }
if ($checks.digest -ne "sha256:$digest") {throw 'Checksum file mismatch'}
$lines=[Text.Encoding]::UTF8.GetString($bytes).Trim() -split '\r?\n'
if ($lines.Count -ne 3) {throw 'Missing checksums'}
Add-Type -AssemblyName System.Net.Http
$client=[Net.Http.HttpClient]::new()
$client.Timeout=[TimeSpan]::FromSeconds(40)
try {
foreach($suffix in 'x64-setup.exe','mac-arm64.dmg','mac-x64.dmg') {
  $name="LeenFlow-$Version-$suffix"
  $file=$release.assets | Where-Object name -eq $name
  if ($file.size -lt 10000000 -or $file.state -ne 'uploaded' -or $file.digest -notmatch '^sha256:([a-f0-9]{64})$') {throw "Missing $name"}
  if ($lines -notcontains "$($Matches[1])  $name") {throw "Digest mismatch $name"}
  # Use the same system network settings as the checksum download. Reject a
  # full response before reading its body if the server ignores Range.
  $request=[Net.Http.HttpRequestMessage]::new([Net.Http.HttpMethod]::Get,$file.browser_download_url)
  $response=$null
  try {
    $request.Headers.Range=[Net.Http.Headers.RangeHeaderValue]::new(0,31)
    $response=$client.SendAsync($request,[Net.Http.HttpCompletionOption]::ResponseHeadersRead).GetAwaiter().GetResult()
    if ([int]$response.StatusCode -ne 206 -or $response.Content.Headers.ContentLength -ne 32 -or
        $response.Content.Headers.ContentRange.ToString() -ne "bytes 0-31/$($file.size)" -or
        $response.Content.ReadAsByteArrayAsync().GetAwaiter().GetResult().Length -ne 32) {throw "$name invalid range response"}
    Write-Output "$name 206:32 $($file.digest)"
  } finally {
    if ($response) {$response.Dispose()}
    $request.Dispose()
  }
}
} finally {$client.Dispose()}
Write-Output $release.html_url
