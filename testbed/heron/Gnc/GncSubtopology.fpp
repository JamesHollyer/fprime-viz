module Gnc {

  constant BASE_ID = 0x21000000
  constant QUEUE_SIZE = 10
  constant STACK_SIZE = 128 * 1024

  instance gncRateGroup: Svc.ActiveRateGroup base id BASE_ID + 0x00000 \
    queue size QUEUE_SIZE stack size STACK_SIZE priority 66
  instance guidance: Gnc.GuidanceManager base id BASE_ID + 0x01000 \
    queue size QUEUE_SIZE stack size STACK_SIZE priority 62
  instance descentGuidance: Gnc.DescentGuidance base id BASE_ID + 0x02000 \
    queue size QUEUE_SIZE stack size 256 * 1024 priority 65
  instance attitudeController: Gnc.AttitudeController base id BASE_ID + 0x03000 \
    queue size 20 stack size STACK_SIZE priority 67
  instance thrustAllocator: Gnc.ThrustAllocator base id BASE_ID + 0x04000

  @ Guidance, navigation and control. Navigation is its own subtopology inside this one.
  topology Subtopology {

    instance Nav.Subtopology

    instance gncRateGroup
    instance guidance
    instance descentGuidance
    instance attitudeController
    instance thrustAllocator

    connections GncScheduling {
      gncRateGroup.RateGroupMemberOut[0] -> guidance.schedIn
      gncRateGroup.RateGroupMemberOut[1] -> descentGuidance.schedIn
      gncRateGroup.RateGroupMemberOut[2] -> attitudeController.schedIn
    }

    connections Guidance {
      Nav.Subtopology.stateOut[2] -> guidance.stateIn
      Nav.Subtopology.stateOut[3] -> descentGuidance.stateIn
      Nav.Subtopology.hazardMapOut -> descentGuidance.hazardMapIn
      descentGuidance.attitudeTargetOut -> guidance.descentTargetIn
    }

    connections Control {
      Nav.Subtopology.stateOut[4] -> attitudeController.stateIn
      guidance.targetOut -> attitudeController.targetIn
      attitudeController.torqueOut -> thrustAllocator.torqueIn
      descentGuidance.thrustOut -> thrustAllocator.thrustIn
    }

    @ 50 Hz cycle for navigation
    port navCycleIn = Nav.Subtopology.cycleIn

    @ 10 Hz cycle for guidance and control
    port cycleIn = gncRateGroup.CycleIn

    @ Mission phase
    port guidancePhaseIn = guidance.phaseIn
    port descentPhaseIn = descentGuidance.phaseIn

    @ Propellant state for the descent mass estimate
    port propStateIn = descentGuidance.propStateIn

    @ RCS pulse commands, one per thruster
    port pulseOut = thrustAllocator.pulseOut

    @ Main engine throttle
    port throttleOut = thrustAllocator.throttleOut

    @ Navigation state for the rest of the vehicle (indices 5 and up are free)
    port navStateOut = Nav.Subtopology.stateOut

    @ Fault reports
    port descentFaultOut = descentGuidance.faultOut
    port controllerFaultOut = attitudeController.faultOut

  }

}
