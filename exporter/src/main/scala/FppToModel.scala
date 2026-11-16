package fprimeviz

import fpp.compiler.analysis._
import fpp.compiler.ast._
import fpp.compiler.tools.ToolUtils
import fpp.compiler.util._
import io.circe.Json
import scala.util.parsing.input.NoPosition

/** Exports each deployment topology in an FPP model as a JSON topology model.
 *
 *  The model keeps what the stock layout export throws away: the subtopology
 *  tree, topology ports, component kinds, port types and kinds, instance
 *  properties, and where each connection was defined. */
object FppToModel {

  val schemaVersion = 1

  case class Options(
    files: List[File] = Nil,
    dir: String = ".",
    roots: List[String] = Nil,
    all: Boolean = false
  )

  // ----------------------------------------------------------------------
  // JSON helpers
  // ----------------------------------------------------------------------

  private def str(s: String) = Json.fromString(s)
  private def num(n: BigInt) = Json.fromBigInt(n)
  private def optNum(n: Option[BigInt]) = n.map(num).getOrElse(Json.Null)
  private def obj(fields: (String, Json)*) =
    Json.fromFields(fields.filterNot(_._2.isNull))
  private def arr(values: Iterable[Json]) = Json.fromValues(values)

  private def annotation(pre: List[String], post: List[String]): Json =
    (pre ++ post).map(_.trim).filter(_.nonEmpty) match {
      case Nil => Json.Null
      case lines => str(lines.mkString(" "))
    }

  /** Source location, with the file path made relative to the nearest root */
  private def loc(o: Options)(l: Location): Json = {
    val tu = l.tuLocation
    val path = l.file.toString
    val rel = o.roots
      .filter(r => path.startsWith(r + "/"))
      .sortBy(-_.length)
      .headOption
      .map(r => path.substring(r.length + 1))
      .getOrElse(path)
    l.pos match {
      case NoPosition => obj("file" -> str(rel))
      case p => obj(
        "file" -> str(rel),
        "line" -> Json.fromInt(p.line),
        "col" -> Json.fromInt(p.column)
      )
    }
  }

  // ----------------------------------------------------------------------
  // Components
  // ----------------------------------------------------------------------

  private def portJson(a: Analysis, o: Options)(name: String, pi: PortInstance): Json = {
    val common = List(
      "name" -> str(name),
      "direction" -> pi.getDirection.map(d => str(d.toString)).getOrElse(Json.Null),
      "type" -> pi.getType.map(t => str(t.show(a))).getOrElse(Json.Null),
      "size" -> Json.fromInt(pi.getArraySize),
      "loc" -> loc(o)(pi.getLoc)
    )
    val specific = pi match {
      case g: PortInstance.General =>
        val (kind, extra) = g.kind match {
          case PortInstance.General.Kind.AsyncInput(priority, queueFull) =>
            ("async", List(
              "priority" -> optNum(priority),
              "queueFull" -> str(queueFull.toString)
            ))
          case PortInstance.General.Kind.GuardedInput => ("guarded", Nil)
          case PortInstance.General.Kind.SyncInput => ("sync", Nil)
          case PortInstance.General.Kind.Output => ("output", Nil)
        }
        List(
          "kind" -> str(kind),
          "annotation" -> annotation(g.aNode._1, g.aNode._3)
        ) ++ extra
      case s: PortInstance.Special =>
        List(
          "kind" -> str("special"),
          "special" -> str(s.specifier.kind.toString),
          "annotation" -> annotation(s.aNode._1, s.aNode._3)
        )
      case _: PortInstance.Internal => List("kind" -> str("internal"))
      case _: PortInstance.Topology => List("kind" -> str("topology"))
    }
    obj((common ++ specific)*)
  }

  private def componentJson(a: Analysis, o: Options)(c: Component): Json = {
    val (pre, node, post) = c.aNode
    val name = a.getQualifiedName(Symbol.Component(c.aNode)).toString
    val ports = c.portMap.toList.sortBy(_._2.getLoc.pos.line).map {
      case (n, pi) => portJson(a, o)(n, pi)
    }
    obj(
      "name" -> str(name),
      "kind" -> str(node.data.kind.toString),
      "annotation" -> annotation(pre, post),
      "loc" -> loc(o)(Locations.get(node.id)),
      "ports" -> arr(ports),
      "commands" -> arr(c.commandMap.toList.sortBy(_._1).map(p => str(p._2.getName))),
      "telemetry" -> arr(c.tlmChannelMap.toList.sortBy(_._1).map(p => str(p._2.getName))),
      "events" -> arr(c.eventMap.toList.sortBy(_._1).map(p => str(p._2.getName))),
      "params" -> arr(c.paramMap.toList.sortBy(_._1).map(p => str(p._2.getName)))
    )
  }

  // ----------------------------------------------------------------------
  // Topologies
  // ----------------------------------------------------------------------

  /** One node of the subtopology tree rooted at a deployment */
  private case class TopNode(symbol: Symbol.Topology, top: Topology, depth: Int)

  /** Visits the import tree, shallowest first. A topology reached twice keeps
   *  its deepest position, so instances land in the most specific owner. */
  private def topologyTree(a: Analysis, root: Symbol.Topology): List[TopNode] = {
    def visit(s: Symbol.Topology, depth: Int, seen: Set[Symbol.Topology]): List[TopNode] =
      if (seen.contains(s)) Nil
      else {
        val top = a.topologyMap(s)
        TopNode(s, top, depth) ::
          top.getImportedTopologySymbols(a).sortBy(a.getQualifiedName(_).toString)
            .flatMap(visit(_, depth + 1, seen + s))
      }
    val all = visit(root, 0, Set())
    all.groupBy(_.symbol).values.map(_.maxBy(_.depth)).toList
      .sortBy(n => (n.depth, n.top.getQualifiedName.toString))
  }

  private def endpointJson(e: Connection.Endpoint, number: Option[Int]): Json = {
    def via(e: Connection.Endpoint): List[Json] = e.topologyPort match {
      case None => Nil
      case Some(tp) =>
        obj(
          "topology" -> str(tp.port.interfaceInstance.getQualifiedName.toString),
          "port" -> str(tp.port.portInstance.getUnqualifiedName),
          "index" -> tp.portNumber.map(Json.fromInt).getOrElse(Json.Null)
        ) :: via(tp)
    }
    obj(
      "instance" -> str(e.port.interfaceInstance.getQualifiedName.toString),
      "port" -> str(e.port.portInstance.getUnqualifiedName),
      "index" -> number.orElse(e.portNumber).map(Json.fromInt).getOrElse(Json.Null),
      "via" -> (via(e) match { case Nil => Json.Null; case l => arr(l) })
    )
  }

  private def modelJson(a: Analysis, o: Options)(root: Symbol.Topology): Json = {
    val top = a.topologyMap(root)
    val tree = topologyTree(a, root)

    // Owner of each component instance: the deepest topology that lists it directly
    val owner: Map[String, String] = tree.sortBy(_.depth).foldLeft(Map[String, String]()) {
      (m, n) => n.top.directComponentInstances.keys.foldLeft(m) { (m1, s) =>
        m1 + (a.componentInstanceMap(s).getQualifiedName.toString -> n.top.getQualifiedName.toString)
      }
    }

    // Topology that defines each connection locally. Connections are keyed by
    // their text because hashing one walks the whole topology behind each endpoint.
    def key(graph: String, c: Connection) = s"$graph|$c"
    val definedIn: Map[String, String] = tree.sortBy(_.depth).foldLeft(Map[String, String]()) {
      (m, n) => n.top.localConnectionMap.foldLeft(m) { case (m1, (graph, cs)) =>
        cs.foldLeft(m1)((m2, c) => m2 + (key(graph, c) -> n.top.getQualifiedName.toString))
      }
    }

    // Pattern connections carry the location of the pattern specifier that made them
    def locKey(l: Location) = s"${l.file}:${l.pos.line}:${l.pos.column}"
    val patternLocs: Set[String] =
      tree.flatMap(_.top.patternMap.values.map(p => locKey(p.getLoc))).toSet

    val instances = top.instanceMap.keys.toList.flatMap(_.getComponentInstanceOpt)
      .distinctBy(_.getQualifiedName.toString).sortBy(_.getQualifiedName.toString)
    val components = instances.map(_.component).distinctBy(c => c.aNode._2.id)

    val topologiesJson = tree.map { n =>
      val t = n.top
      val (pre, node, post) = t.aNode
      val ports = t.portMap.toList.sortBy(_._2.getLoc.pos.line).map { case (name, tp) =>
        val (ppre, _, ppost) = tp.aNode
        obj(
          "name" -> str(name),
          "annotation" -> annotation(ppre, ppost),
          "instance" -> str(tp.pii.interfaceInstance.getQualifiedName.toString),
          "port" -> str(tp.pii.portInstance.getUnqualifiedName),
          "direction" -> tp.pii.portInstance.getDirection.map(d => str(d.toString)).getOrElse(Json.Null),
          "type" -> tp.pii.portInstance.getType.map(ty => str(ty.show(a))).getOrElse(Json.Null),
          "size" -> Json.fromInt(tp.pii.portInstance.getArraySize),
          "loc" -> loc(o)(tp.getLoc)
        )
      }
      obj(
        "name" -> str(t.getQualifiedName.toString),
        "isDeployment" -> Json.fromBoolean(node.data.isDeployment),
        "depth" -> Json.fromInt(n.depth),
        "annotation" -> annotation(pre, post),
        "loc" -> loc(o)(t.getLoc),
        "imports" -> arr(t.getImportedTopologySymbols(a)
          .map(s => a.getQualifiedName(s).toString).sorted.map(str)),
        "instances" -> arr(t.directComponentInstances.keys.toList
          .map(s => a.componentInstanceMap(s).getQualifiedName.toString).sorted.map(str)),
        "ports" -> arr(ports)
      )
    }

    val instancesJson = instances.map { ci =>
      val (pre, node, post) = ci.aNode
      val name = ci.getQualifiedName.toString
      obj(
        "name" -> str(name),
        "component" -> str(a.getQualifiedName(Symbol.Component(ci.component.aNode)).toString),
        "topology" -> str(owner.getOrElse(name, top.getQualifiedName.toString)),
        "baseId" -> num(ci.baseId),
        "queueSize" -> optNum(ci.queueSize),
        "stackSize" -> optNum(ci.stackSize),
        "priority" -> optNum(ci.priority),
        "cpu" -> optNum(ci.cpu),
        "annotation" -> annotation(pre, post),
        "loc" -> loc(o)(ci.getLoc)
      )
    }

    val connectionsJson = top.connectionMap.toList.sortBy(_._1).flatMap { case (graph, cs) =>
      top.sortConnections(cs).map { c =>
        obj(
          "graph" -> str(graph),
          "pattern" -> (if (patternLocs.contains(locKey(c.getLoc))) Json.True else Json.Null),
          "from" -> endpointJson(c.from, top.fromPortNumberMap.get(c)),
          "to" -> endpointJson(c.to, top.toPortNumberMap.get(c)),
          "definedIn" -> definedIn.get(key(graph, c)).map(str).getOrElse(Json.Null),
          "unmatched" -> (if (c.isUnmatched) Json.True else Json.Null),
          "loc" -> loc(o)(c.getLoc)
        )
      }
    }

    val unconnectedJson = top.unconnectedPortSet.toList.map { pii =>
      obj(
        "instance" -> str(pii.interfaceInstance.getQualifiedName.toString),
        "port" -> str(pii.portInstance.getUnqualifiedName)
      )
    }

    obj(
      "schema" -> Json.fromInt(schemaVersion),
      "topology" -> str(top.getQualifiedName.toString),
      "topologies" -> arr(topologiesJson),
      "components" -> arr(components.map(componentJson(a, o))),
      "instances" -> arr(instancesJson),
      "connections" -> arr(connectionsJson),
      "unconnected" -> arr(unconnectedJson)
    )
  }

  // ----------------------------------------------------------------------
  // Tool
  // ----------------------------------------------------------------------

  def command(o: Options): Result.Result[Unit] = {
    val files = o.files.reverse
    val a0 = Analysis(inputFileSet = files.toSet)
    for {
      tul <- ToolUtils.parseFiles(files)
      aTul <- fpp.compiler.analysis.CheckSemantics.tuList(a0, tul)
    } yield {
      val a = aTul._1
      val tops = a.topologyMap.toList
        .filter { case (_, t) => o.all || t.aNode._2.data.isDeployment }
        .sortBy(_._2.getQualifiedName.toString)
      if (tops.isEmpty) System.err.println("fpp-to-model: no deployment topology found")
      java.nio.file.Files.createDirectories(java.nio.file.Paths.get(o.dir))
      tops.foreach { case (s, t) =>
        val name = t.getQualifiedName.toString.replace(".", "_")
        val path = java.nio.file.Paths.get(o.dir, s"$name.model.json")
        java.nio.file.Files.writeString(path, modelJson(a, o)(s).spaces2 + "\n")
        System.err.println(s"wrote $path")
      }
    }
  }

  def main(args: Array[String]): Unit = {
    def parse(rest: List[String], o: Options): Options = rest match {
      case ("-d" | "--directory") :: d :: tail => parse(tail, o.copy(dir = d))
      case ("-r" | "--root") :: r :: tail =>
        val abs = java.nio.file.Paths.get(r).toAbsolutePath.normalize.toString
        parse(tail, o.copy(roots = abs :: o.roots))
      case "--all" :: tail => parse(tail, o.copy(all = true))
      case ("-f" | "--files") :: list :: tail =>
        val src = scala.io.Source.fromFile(list)
        val names = try src.getLines().map(_.trim).filter(_.nonEmpty).toList finally src.close()
        parse(tail, o.copy(files = names.reverse.map(File.fromString) ::: o.files))
      case ("-h" | "--help") :: _ =>
        println(
          """usage: fpp-to-model [-d dir] [-r root]... [--all] [-f list] file.fpp...
            |  -d, --directory  output directory (default .)
            |  -f, --files      read more file names from this file, one per line
            |  -r, --root       make source paths relative to this directory (repeatable)
            |      --all        export every topology, not only deployment topologies""".stripMargin)
        sys.exit(0)
      case f :: tail => parse(tail, o.copy(files = File.fromString(f) :: o.files))
      case Nil => o
    }
    val o = parse(args.toList, Options())
    Error.setTool(Tool("fpp-to-model"))
    command(o) match {
      case Left(error) => error.print; sys.exit(1)
      case Right(_) => ()
    }
  }

}
