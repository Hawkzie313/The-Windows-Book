& dism.exe /Online /Cleanup-Image /StartComponentCleanup /Quiet | Out-Null
if ($LASTEXITCODE -ne 0) { throw "DISM finished with code $LASTEXITCODE" }
"Component store cleaned"
