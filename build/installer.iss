; 宝贝闯关 Windows 安装包（Inno Setup 6.3+）
; 由 build/build.ps1 的 installer 目标调用：
;   ISCC.exe /DAppVersion=0.1.0 build/installer.iss
; 前置：已有免安装版目录 build/out/<版本>/KidQuest-win32-x64（electron-packager 产物）
; 产物：build/out/<版本>/KidQuest-Setup-<版本>.exe
; 特点：按用户安装（不弹 UAC）、简体中文向导、开始菜单 + 可选桌面快捷方式、可卸载

#ifndef AppVersion
  #define AppVersion "0.1.0"
#endif

#define AppName "宝贝闯关"
#define AppPublisher "kid-quest"
#define AppExeName "KidQuest.exe"
#define AppId "{{B3851F34-5DDE-428A-801B-F689B5E1B8EF}"

[Setup]
AppId={#AppId}
AppName={#AppName}
AppVersion={#AppVersion}
AppVerName={#AppName} {#AppVersion}
AppPublisher={#AppPublisher}
VersionInfoVersion={#AppVersion}
VersionInfoProductName={#AppName}
VersionInfoDescription={#AppName} 安装程序
VersionInfoCompany={#AppPublisher}

; 按当前用户安装到 %LOCALAPPDATA%\Programs\KidQuest，孩子家长不需要管理员权限
DefaultDirName={autopf}\KidQuest
DefaultGroupName={#AppName}
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=commandline
DisableProgramGroupPage=yes

; 产物与压缩
OutputDir=out\{#AppVersion}
OutputBaseFilename=KidQuest-Setup-{#AppVersion}
Compression=lzma2/max
SolidCompression=yes

; 外观与兼容
WizardStyle=modern
SetupLogging=yes
ShowLanguageDialog=no
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0

; 安装时若游戏正在运行，提示关闭（避免文件占用）
CloseApplications=yes
RestartApplications=no

UninstallDisplayName={#AppName}
UninstallDisplayIcon={app}\{#AppExeName}

[Languages]
Name: "chinesesimplified"; MessagesFile: "innosetup\ChineseSimplified.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"; Flags: checkedonce

[Files]
; 直接复用免安装版目录，免安装版与安装版内容完全一致
Source: "out\{#AppVersion}\KidQuest-win32-x64\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{autoprograms}\{#AppName}"; Filename: "{app}\{#AppExeName}"
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\{#AppExeName}"; Tasks: desktopicon

[Run]
Filename: "{app}\{#AppExeName}"; Description: "{cm:LaunchProgram,{#AppName}}"; Flags: nowait postinstall skipifsilent
