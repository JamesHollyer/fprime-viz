// ======================================================================
// \title  AntennaDeployer.hpp
// \brief  hpp file for AntennaDeployer component implementation class
// ======================================================================

#ifndef Comms_AntennaDeployer_HPP
#define Comms_AntennaDeployer_HPP

#include "Comms/AntennaDeployerComponentAc.hpp"

namespace Comms {

class AntennaDeployer final : public AntennaDeployerComponentBase {

public:
  // ----------------------------------------------------------------------
  // Component construction and destruction
  // ----------------------------------------------------------------------

  //! Construct AntennaDeployer object
  AntennaDeployer(const char *const compName //!< The component name
  );

  //! Destroy AntennaDeployer object
  ~AntennaDeployer();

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

  //! Handler implementation for command DEPLOY
  //!
  //! Fire the burn wire
  void DEPLOY_cmdHandler(FwOpcodeType opCode, //!< The opcode
                         U32 cmdSeq           //!< The command sequence number
                         ) override;

private:
  bool m_deployed = false;  //!< Antenna has been released
  U32 m_burnCycles = 0;     //!< Cycles left with the burn wire on
};

} // namespace Comms

#endif
