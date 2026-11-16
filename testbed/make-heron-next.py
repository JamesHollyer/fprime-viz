#!/usr/bin/env python3
"""Builds testbed/heron-next from testbed/heron.

heron-next is the "after" side of a plausible pull request, used to exercise
the comparison view on a larger system. Every edit must apply exactly once.
"""
import pathlib, shutil, sys

here = pathlib.Path(__file__).resolve().parent
src, dst = here / "heron", here / "heron-next"
if dst.exists():
    shutil.rmtree(dst)
# Sources only: leave build outputs and run logs behind
shutil.copytree(src, dst, ignore=shutil.ignore_patterns("build-*", "logs", "DpCat"))


def edit(rel, old, new):
    p = dst / rel
    s = p.read_text()
    if s.count(old) != 1:
        sys.exit(f"{rel}: expected exactly one match for {old!r}, found {s.count(old)}")
    p.write_text(s.replace(old, new))


NAV = "Nav/NavSubtopology.fpp"
TOP = "Top/topology.fpp"

# 1. Redundant laser altimeter inside the navigation subtopology
edit(NAV, "  instance lidar: Nav.DopplerLidar",
     "  instance altimeterB: Nav.LaserAltimeter base id BASE_ID + 0x1A000 \\\n"
     "    queue size QUEUE_SIZE stack size STACK_SIZE priority 64\n"
     "  instance lidar: Nav.DopplerLidar")
edit(NAV, "    instance altimeter\n", "    instance altimeter\n    instance altimeterB\n")
edit(NAV, "      navRateGroup.RateGroupMemberOut[9] -> navFilter.schedIn\n",
     "      navRateGroup.RateGroupMemberOut[9] -> navFilter.schedIn\n"
     "      navRateGroup.RateGroupMemberOut[10] -> altimeterB.schedIn\n")
edit(NAV, "      altimeter.i2cOut -> navI2c.writeRead\n",
     "      altimeter.i2cOut -> navI2c.writeRead\n      altimeterB.i2cOut -> navI2c.writeRead\n")
edit(NAV, "      altimeter.rangeOut[0] -> navFilter.rangeIn\n",
     "      altimeter.rangeOut[0] -> navFilter.rangeIn[0]\n      altimeterB.rangeOut[0] -> navFilter.rangeIn[1]\n")
edit("Nav/Nav.fpp", "    async input port rangeIn: Nav.Range\n    async input port velocityIn",
     "    async input port rangeIn: [2] Nav.Range\n    async input port velocityIn")
edit(TOP, "      phaseManager.phaseOut[14] -> xband.phaseIn\n",
     "      phaseManager.phaseOut[14] -> xband.phaseIn\n      phaseManager.phaseOut[15] -> Nav.altimeterB.phaseIn\n")
edit(TOP, "      touchdownMonitor.faultOut          -> faultProtection.faultIn[18]\n",
     "      touchdownMonitor.faultOut          -> faultProtection.faultIn[18]\n"
     "      Nav.altimeterB.faultOut            -> faultProtection.faultIn[19]\n")

# 2. Descoped payload: remove one payload interface and its four connections
P = "Payloads/PayloadsSubtopology.fpp"
edit(P, "  instance adhesionExperiment: Payloads.PayloadInterface base id BASE_ID + 0x13000 queue size QUEUE_SIZE\n", "")
edit(P, "    instance adhesionExperiment\n", "")
edit(P, "      payloadRateGroup.RateGroupMemberOut[4] -> adhesionExperiment.schedIn\n", "")
edit(P, "      payloadManager.enableOut[3] -> adhesionExperiment.enableIn\n", "")
edit(P, "      adhesionExperiment.powerRequestOut -> payloadManager.powerRequestIn[3]\n", "")
edit(P, "      adhesionExperiment.dataOut -> dataRouter.dataIn[3]\n", "")

# 3. Rewire: the descent cameras move to a dedicated SPI bus
edit(NAV, "  instance cameraBufferManager:", "  instance cameraSpi: Drv.LinuxSpiDriver base id BASE_ID + 0x04000\n  instance cameraBufferManager:")
edit(NAV, "    instance cameraBufferManager\n", "    instance cameraBufferManager\n    instance cameraSpi\n")
edit(NAV, "      trnCamera.spiOut -> navSpi.SpiWriteRead\n", "      trnCamera.spiOut -> cameraSpi.SpiWriteRead\n")
edit(NAV, "      hazardCamera.spiOut -> navSpi.SpiWriteRead\n", "      hazardCamera.spiOut -> cameraSpi.SpiWriteRead\n")

# 4. Property changes
edit(NAV, "queue size 40 stack size STACK_SIZE priority 68", "queue size 40 stack size STACK_SIZE priority 69")
edit("Gnc/GncSubtopology.fpp", "queue size QUEUE_SIZE stack size 256 * 1024 priority 65", "queue size QUEUE_SIZE stack size 512 * 1024 priority 65")

# 5. Touchdown now also inhibits the RCS: new ports, a new topology port and a new connection
edit("Landing/Landing.fpp", "    output port engineCutoffOut: Prop.EngineCutoff\n", "    output port engineCutoffOut: [2] Prop.EngineCutoff\n")
edit("Gnc/Gnc.fpp", "    sync input port thrustIn: Gnc.ThrustCommand\n",
     "    sync input port thrustIn: Gnc.ThrustCommand\n"
     "    @ Stops all RCS firing at touchdown\n"
     "    sync input port inhibitIn: Prop.EngineCutoff\n")
edit("Gnc/GncSubtopology.fpp", "    @ Main engine throttle\n    port throttleOut = thrustAllocator.throttleOut\n",
     "    @ Main engine throttle\n    port throttleOut = thrustAllocator.throttleOut\n\n"
     "    @ RCS inhibit at touchdown\n    port rcsInhibitIn = thrustAllocator.inhibitIn\n")
edit(TOP, "      touchdownMonitor.engineCutoffOut -> Prop.Subtopology.engineCutoffIn\n",
     "      touchdownMonitor.engineCutoffOut[0] -> Prop.Subtopology.engineCutoffIn\n"
     "      touchdownMonitor.engineCutoffOut[1] -> Gnc.Subtopology.rcsInhibitIn\n")

# 6. Removed connection: X-band faults no longer reach fault protection
edit(TOP, "      xband.faultOut                     -> faultProtection.faultIn[17]\n", "")

print(f"wrote {dst}")
