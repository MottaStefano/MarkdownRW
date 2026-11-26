; Registers Markdown RW in "Default apps" (Settings > Apps > Default apps),
; so the app has its own page there and can be chosen for .md files.

!macro customInstall
  WriteRegStr SHCTX "Software\MarkdownRW\Capabilities" "ApplicationName" "Markdown RW"
  WriteRegStr SHCTX "Software\MarkdownRW\Capabilities" "ApplicationDescription" "Lettore ed editor di file Markdown con vista impaginata e sorgente"
  WriteRegStr SHCTX "Software\MarkdownRW\Capabilities" "ApplicationIcon" "$INSTDIR\MarkdownRW.exe,0"
  WriteRegStr SHCTX "Software\MarkdownRW\Capabilities\FileAssociations" ".md" "MarkdownRW.md"
  WriteRegStr SHCTX "Software\MarkdownRW\Capabilities\FileAssociations" ".markdown" "MarkdownRW.md"
  WriteRegStr SHCTX "Software\MarkdownRW\Capabilities\FileAssociations" ".mdown" "MarkdownRW.md"
  WriteRegStr SHCTX "Software\MarkdownRW\Capabilities\FileAssociations" ".mkd" "MarkdownRW.md"
  WriteRegStr SHCTX "Software\MarkdownRW\Capabilities\FileAssociations" ".mkdn" "MarkdownRW.md"
  WriteRegStr SHCTX "Software\MarkdownRW\Capabilities\FileAssociations" ".mdwn" "MarkdownRW.md"
  WriteRegStr SHCTX "Software\RegisteredApplications" "Markdown RW" "Software\MarkdownRW\Capabilities"
!macroend

!macro customUnInstall
  DeleteRegValue SHCTX "Software\RegisteredApplications" "Markdown RW"
  DeleteRegKey SHCTX "Software\MarkdownRW"
!macroend
