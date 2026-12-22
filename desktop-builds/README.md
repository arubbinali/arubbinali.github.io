# Desktop builds

Packages three projects from the portfolio as Windows apps:

| App | Source |
| --- | --- |
| Inheritance-Calculator.exe | `inheritance/Inheritance.py` |
| MathLab-GUI.exe | `mathlab/mathlab_gui.py` |
| MySQL-Query-Visualizer.exe | `visualizer/main.py` |

Run the **Desktop apps** workflow from the Actions tab. It builds each app on
Windows, starts it to check that it opens, and publishes the files to the
`desktop-apps` release. The Projects page shows a download button for every
file it finds there.

Changes from the original sources: MathLab GUI uses bundled assets instead of
hardcoded `C:/Users` paths, and the visualizer asks for the MySQL connection
when it starts, so no password is stored in the code.
