param([int]$Web,[int]$Cache)
$ErrorActionPreference='Stop'
$server=Get-Process -Id $Web
$redis=Get-Process -Id $Cache
while(!$server.HasExited -and !$redis.HasExited){
  $server.Refresh()
  $redis.Refresh()
  $t=[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
  [Console]::WriteLine("$t $($server.TotalProcessorTime.Ticks) $($server.WorkingSet64) $($redis.TotalProcessorTime.Ticks) $($redis.WorkingSet64)")
  Start-Sleep -Milliseconds 1000
}
