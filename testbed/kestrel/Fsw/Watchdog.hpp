// ======================================================================
// \title  Watchdog.hpp
// \brief  hpp file for Watchdog component implementation class
// ======================================================================

#ifndef Fsw_Watchdog_HPP
#define Fsw_Watchdog_HPP

#include "Fsw/WatchdogComponentAc.hpp"

namespace Fsw {

class Watchdog final : public WatchdogComponentBase {

public:
  // ----------------------------------------------------------------------
  // Component construction and destruction
  // ----------------------------------------------------------------------

  //! Construct Watchdog object
  Watchdog(const char *const compName //!< The component name
  );

  //! Destroy Watchdog object
  ~Watchdog();

private:
  // ----------------------------------------------------------------------
  // Handler implementations for typed input ports
  // ----------------------------------------------------------------------

  //! Handler implementation for schedIn
  void schedIn_handler(FwIndexType portNum, //!< The port number
                       U32 context          //!< The call order
                       ) override;

private:
  // ----------------------------------------------------------------------
  // Handler implementations for commands
  // ----------------------------------------------------------------------

  //! Handler implementation for command FORCE_RESET
  //!
  //! Stop kicking, forcing a reset
  void FORCE_RESET_cmdHandler(FwOpcodeType opCode, //!< The opcode
                              U32 cmdSeq //!< The command sequence number
                              ) override;

private:
  bool m_level = false;       //!< Current level of the kick line
  bool m_forceReset = false;  //!< Stop kicking
};

} // namespace Fsw

#endif
