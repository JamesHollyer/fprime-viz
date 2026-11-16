#!/usr/bin/env python3
"""Builds testbed/kestrel-next from testbed/kestrel.

kestrel-next is the "after" side of a plausible pull request, used to exercise
the comparison view. Every edit below must apply exactly once or the script fails.
"""
import pathlib, shutil, sys

here = pathlib.Path(__file__).resolve().parent
src, dst = here / "kestrel", here / "kestrel-next"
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


# 1. New subsystem: cold-gas propulsion (new component, two new instances)
(dst / "Prop").mkdir()
(dst / "Prop" / "Prop.fpp").write_text('''@ Cold-gas propulsion
module Prop {

  @ Fires the cold-gas thrusters for orbit maintenance
  active component ThrusterController {
    include "../Common/StdPorts.fppi"
    include "../Common/PingPorts.fppi"
    async input port schedIn: Svc.Sched drop
    async input port modeIn: Fsw.ModeChange
    @ Thruster valve enable
    output port valveOut: Drv.GpioWrite
    @ Ask the EPS to power the valve driver
    output port switchRequestOut: Eps.SwitchCmd
    output port faultOut: Fsw.FaultReport
    @ Total impulse delivered
    telemetry TotalImpulseNs: F32
    @ Burn finished
    event BurnComplete(durationMs: U32) severity activity high format "Burn complete after {} ms"
    @ Fire the thrusters
    async command BURN(durationMs: U32)
  }

}
''')
edit("Kestrel/Top/instances.fpp", "  instance antennaDeployer: Comms.AntennaDeployer base id 0x34004000\n"
     "  instance antennaGpio: Drv.LinuxGpioDriver base id 0x34005000\n",
     "\n  # ----------------------------------------------------------------------\n"
     "  # Propulsion\n"
     "  # ----------------------------------------------------------------------\n\n"
     "  instance thrusterController: Prop.ThrusterController base id 0x35000000 \\\n"
     "    queue size Default.QUEUE_SIZE stack size Default.STACK_SIZE priority 36\n"
     "  instance propValveGpio: Drv.LinuxGpioDriver base id 0x35001000\n")

# 2. Removed instances: the antenna deployer and its GPIO (deployment is now a ground procedure)
edit("Kestrel/Top/topology.fpp", "    instance antennaDeployer\n    instance antennaGpio\n",
     "\n    instance thrusterController\n    instance propValveGpio\n")
edit("Kestrel/Top/topology.fpp", "      antennaDeployer.burnWireOut -> antennaGpio.gpioWrite\n", "")

# 3. Rate group changes: thruster takes slot 8, xband shifts to 9 (a port-number-only change)
edit("Kestrel/Top/topology.fpp",
     "      rgSlow.RateGroupMemberOut[8] -> xband.schedIn\n"
     "      rgSlow.RateGroupMemberOut[9] -> antennaDeployer.schedIn\n",
     "      rgSlow.RateGroupMemberOut[8] -> thrusterController.schedIn\n"
     "      rgSlow.RateGroupMemberOut[9] -> xband.schedIn\n")

# 4. New connections for propulsion, including a new connection graph
edit("Kestrel/Top/topology.fpp", "      modeManager.modeOut[5] -> linkManager.modeIn\n",
     "      modeManager.modeOut[5] -> linkManager.modeIn\n"
     "      modeManager.modeOut[6] -> thrusterController.modeIn\n"
     "      modeManager.modeOut[7] -> imager.modeIn\n")
edit("Kestrel/Top/topology.fpp", "      xband.faultOut                      -> faultMonitor.faultIn[8]\n",
     "      xband.faultOut                      -> faultMonitor.faultIn[8]\n"
     "      thrusterController.faultOut         -> faultMonitor.faultIn[9]\n")
edit("Kestrel/Top/topology.fpp", "    connections RadioLinks {\n",
     "    connections Propulsion {\n"
     "      thrusterController.valveOut -> propValveGpio.gpioWrite\n"
     "      thrusterController.switchRequestOut -> Eps.Subtopology.switchRequestIn[4]\n"
     "    }\n\n"
     "    connections RadioLinks {\n")

# 5. Changed port: the EPS accepts a fifth switch requester (array size 4 -> 5)
edit("Eps/Eps.fpp", "async input port switchRequestIn: [4] Eps.SwitchCmd",
     "async input port switchRequestIn: [5] Eps.SwitchCmd")

# 6. New port on an existing component: the imager now listens for mode changes
edit("Payload/Payload.fpp", "    output port spiOut: Drv.SpiWriteRead\n    @ Raw frame to the compressor\n",
     "    output port spiOut: Drv.SpiWriteRead\n"
     "    @ Mission mode, the imager powers down its sensor outside IMAGING\n"
     "    async input port modeIn: Fsw.ModeChange\n"
     "    @ Raw frame to the compressor\n")

# 7. Rewired connection: the X-band transmitter moves from the radio SPI bus to the payload SPI bus
edit("Kestrel/Top/topology.fpp", "      xband.spiOut -> radioSpi.SpiWriteRead\n", "      xband.spiOut -> payloadSpi.SpiWriteRead\n")

# 8. Removed connection: PDU faults no longer go to the fault monitor
edit("Kestrel/Top/topology.fpp", "      Eps.Subtopology.pduFaultOut         -> faultMonitor.faultIn[5]\n", "")

# 9. Property changes: controller priority and fault monitor queue depth
edit("Gnc/GncSubtopology.fpp", "queue size 20 stack size STACK_SIZE priority 57", "queue size 20 stack size STACK_SIZE priority 59")
edit("Kestrel/Top/instances.fpp", "instance faultMonitor: Fsw.FaultMonitor base id 0x31001000 \\\n    queue size 30",
     "instance faultMonitor: Fsw.FaultMonitor base id 0x31001000 \\\n    queue size 40")

# 10. New connection inside a subtopology: the sun sensor also feeds guidance (safe-mode sun pointing)
edit("Gnc/Gnc.fpp", "    @ Sun vector in the body frame\n    output port sunOut: Gnc.Vector3\n",
     "    @ Sun vector in the body frame\n    output port sunOut: [2] Gnc.Vector3\n")
edit("Gnc/Gnc.fpp", "    @ Mission mode from the mode manager\n    async input port modeIn: Fsw.ModeChange\n    @ Attitude target for the controller\n",
     "    @ Mission mode from the mode manager\n    async input port modeIn: Fsw.ModeChange\n"
     "    @ Sun vector for safe-mode sun pointing\n    async input port sunIn: Gnc.Vector3\n"
     "    @ Attitude target for the controller\n")
edit("Gnc/GncSubtopology.fpp", "      sunSensor.sunOut -> attitudeEstimator.sunIn\n",
     "      sunSensor.sunOut[0] -> attitudeEstimator.sunIn\n      sunSensor.sunOut[1] -> guidance.sunIn\n")

print(f"wrote {dst}")
