// fpp-to-model: exports a resolved F Prime topology as a JSON model for fprime-viz.
// The FPP compiler (built from upstream/fpp) is on the classpath as lib/fpp.jar.
name := "fpp-to-model"
organization := "fprimeviz"
version := "0.1.0"
scalaVersion := "3.9.0"
scalacOptions ++= Seq("-deprecation", "-unchecked")
Compile / packageBin / artifactPath := baseDirectory.value / "target" / "fpp-to-model.jar"
