# F Prime Topology Viewer

Shows an F Prime topology as a diagram you can zoom from logical groups down to
components and ports, and compares the topology against any git revision.

## Use

The project must have been generated (`fprime-util generate`).

- **Visualize Topology**: right-click a deployment folder in the Explorer, or run
  *F Prime: Visualize Topology* from the Command Palette.
- **Compare Topology with Git Revision…**: the same places; pick a branch, tag or commit
  to compare the working tree against.
- **Open source**: in the details panel, click a location or a *source* link. Ctrl-click
  (Cmd-click on macOS) a component, group or connection in the diagram to jump straight
  to where it is declared.
- **Refresh**: the refresh button in the panel's title bar reads the project again.

## Needs

Java 23 or newer, to run JPL's FPP compiler (bundled). If it is not on the PATH, set
`fprimeViz.javaHome` in the settings.

On Windows, use it in a WSL window: install the extension while connected to WSL.

Messages from the tool, including warnings, are in the *F Prime Topology* output channel.
