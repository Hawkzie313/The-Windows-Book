$o = & sfc.exe /scannow | Out-String
$o = $o -replace "\x00", ""
if ($o -match 'did not find any integrity violations') { "No problems found" }
elseif ($o -match 'successfully repaired') { "Damaged files were found and repaired — restart your PC" }
elseif ($o -match 'unable to fix') { "SFC found problems it could not fix — run Component store cleanup, then SFC again" }
else { "SFC finished" }