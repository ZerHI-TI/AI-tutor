' Запуск AI-тьютора без консольного окна + тихая проверка обновлений.
' Ярлык на этот файл можно закрепить в меню «Пуск» или на рабочем столе.
Option Explicit
Dim fso, shell, dir
Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")
dir = fso.GetParentFolderName(WScript.ScriptFullName)

shell.CurrentDirectory = dir

' Тихо подтягиваем обновления (fast-forward только; при ошибке просто запускаемся)
shell.Run "cmd /c git pull --ff-only >nul 2>&1", 0, True

' Запускаем приложение; окно консоли скрыто (0), скрипт не ждёт завершения
shell.Run "cmd /c npm start", 0, False
