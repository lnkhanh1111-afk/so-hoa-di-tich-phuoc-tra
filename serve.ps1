param(
  [int]$Port = 8095,
  [string]$Root = $PSScriptRoot
)

if (-not $Root) { $Root = (Get-Location).Path }
$Root = (Resolve-Path $Root).Path

$mimeTypes = @{
  ".html" = "text/html; charset=utf-8"
  ".css"  = "text/css; charset=utf-8"
  ".js"   = "application/javascript; charset=utf-8"
  ".json" = "application/json; charset=utf-8"
  ".jpg"  = "image/jpeg"
  ".jpeg" = "image/jpeg"
  ".png"  = "image/png"
  ".svg"  = "image/svg+xml"
  ".ico"  = "image/x-icon"
}

$listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $Port)
$listener.Start()
Write-Host "Phuoc Tra Heritage Portal running at http://localhost:$Port/ (Root: $Root)"

try {
  while ($true) {
    $client = $listener.AcceptTcpClient()
    try {
      $stream = $client.GetStream()
      $reader = New-Object System.IO.StreamReader($stream, [System.Text.Encoding]::ASCII, $false, 1024, $true)
      $requestLine = $reader.ReadLine()
      if ([string]::IsNullOrWhiteSpace($requestLine)) {
        $client.Close()
        continue
      }
      while ($true) {
        $h = $reader.ReadLine()
        if ([string]::IsNullOrEmpty($h)) { break }
      }

      $parts = $requestLine.Split(" ")
      $rawPath = if ($parts.Length -ge 2) { $parts[1] } else { "/" }
      $cleanPath = ($rawPath -split "\?")[0]
      $cleanPath = [System.Uri]::UnescapeDataString($cleanPath).TrimStart("/")
      if ([string]::IsNullOrEmpty($cleanPath)) { $cleanPath = "index.html" }

      $rel = $cleanPath.Replace("/", "\")
      $fullPath = [System.IO.Path]::GetFullPath((Join-Path $Root $rel))

      if (-not $fullPath.StartsWith($Root, [System.StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path $fullPath -PathType Leaf)) {
        $body = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found")
        $hdr = "HTTP/1.1 404 Not Found`r`nContent-Type: text/plain; charset=utf-8`r`nContent-Length: $($body.Length)`r`nConnection: close`r`n`r`n"
        $hdrBytes = [System.Text.Encoding]::ASCII.GetBytes($hdr)
        $stream.Write($hdrBytes, 0, $hdrBytes.Length)
        $stream.Write($body, 0, $body.Length)
      } else {
        $ext = [System.IO.Path]::GetExtension($fullPath).ToLowerInvariant()
        $ct = if ($mimeTypes.ContainsKey($ext)) { $mimeTypes[$ext] } else { "application/octet-stream" }
        $bytes = [System.IO.File]::ReadAllBytes($fullPath)
        $hdr = "HTTP/1.1 200 OK`r`nContent-Type: $ct`r`nContent-Length: $($bytes.Length)`r`nCache-Control: no-cache`r`nConnection: close`r`n`r`n"
        $hdrBytes = [System.Text.Encoding]::ASCII.GetBytes($hdr)
        $stream.Write($hdrBytes, 0, $hdrBytes.Length)
        $stream.Write($bytes, 0, $bytes.Length)
      }
    } catch {
      # ignore per-connection read resets
    } finally {
      $client.Close()
    }
  }
} finally {
  $listener.Stop()
}
