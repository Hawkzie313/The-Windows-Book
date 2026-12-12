Enable-ComputerRestore -Drive "$env:SystemDrive\" -ErrorAction SilentlyContinue
RegSet 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\SystemRestore' 'SystemRestorePointCreationFrequency' 'DWord' 0
Checkpoint-Computer -Description ("The Windows Book " + (Get-Date -Format 'yyyy-MM-dd HH:mm')) -RestorePointType MODIFY_SETTINGS
"Restore point created"