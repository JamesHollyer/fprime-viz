// ======================================================================
// \title  FaultMonitor.hpp
// \brief  hpp file for FaultMonitor component implementation class
// ======================================================================

#ifndef Fsw_FaultMonitor_HPP
#define Fsw_FaultMonitor_HPP

#include "Fsw/FaultMonitorComponentAc.hpp"

namespace Fsw {

class FaultMonitor final : public FaultMonitorComponentBase {

public:
  // ----------------------------------------------------------------------
  // Component construction and destruction
  // ----------------------------------------------------------------------

  //! Construct FaultMonitor object
  FaultMonitor(const char *const compName //!< The component name
  );

  //! Destroy FaultMonitor object
  ~FaultMonitor();

private:
  // ----------------------------------------------------------------------
  // Handler implementations for typed input ports
  // ----------------------------------------------------------------------

  //! Handler implementation for faultIn
  //!
  //! Fault reports from the subsystems
  void faultIn_handler(FwIndexType portNum, //!< The port number
                       U32 faultId,
                       const Fsw::FaultSeverity &faultSeverity) override;

  //! Handler implementation for pingIn
  //!
  //! Ping input from the health monitor
  void pingIn_handler(FwIndexType portNum, //!< The port number
                      U32 key              //!< Value to return to pinger
                      ) override;

  //! Handler implementation for schedIn
  void schedIn_handler(FwIndexType portNum, //!< The port number
                       U32 context          //!< The call order
                       ) override;

private:
  // ----------------------------------------------------------------------
  // Handler implementations for commands
  // ----------------------------------------------------------------------

  //! Handler implementation for command CLEAR_FAULTS
  //!
  //! Clear latched faults
  void CLEAR_FAULTS_cmdHandler(FwOpcodeType opCode, //!< The opcode
                               U32 cmdSeq //!< The command sequence number
                               ) override;

private:
  U32 m_faultCount = 0;    //!< Faults seen since boot
  U32 m_critical = 0;      //!< Consecutive critical faults
  bool m_responded = false;  //!< A response is latched until CLEAR_FAULTS
};

} // namespace Fsw

#endif
