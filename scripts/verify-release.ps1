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
foreach($suffix in 'x64-setup.exe','mac-arm64.dmg','mac-x64.dmg') {
  $name="LeenFlow-$Version-$suffix"
  $file=$release.assets | Where-Object name -eq $name
  if ($file.size -lt 10000000 -or $file.state -ne 'uploaded' -or $file.digest -notmatch '^sha256:([a-f0-9]{64})$') {throw "Missing $name"}
  if ($lines -notcontains "$($Matches[1])  $name") {throw "Digest mismatch $name"}
  $status=curl.exe --http1.1 --retry 2 --max-time 40 -sSL -o NUL -r 0-31 -w '%{http_code}:%{size_download}' $file.browser_download_url
  if ($status -ne '206:32') {throw "$name HTTP $status"}
  Write-Output "$name $status $($file.digest)"
}
Write-Output $release.html_url
