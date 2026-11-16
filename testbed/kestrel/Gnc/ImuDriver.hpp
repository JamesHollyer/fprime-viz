// ======================================================================
// \title  ImuDriver.hpp
// \brief  hpp file for ImuDriver component implementation class
// ======================================================================

#ifndef Gnc_ImuDriver_HPP
#define Gnc_ImuDriver_HPP

#include "Gnc/ImuDriverComponentAc.hpp"

namespace Gnc {

class ImuDriver final : public ImuDriverComponentBase {

public:
  // ----------------------------------------------------------------------
  // Component construction and destruction
  // ----------------------------------------------------------------------

  //! Construct ImuDriver object
  ImuDriver(const char *const compName //!< The component name
  );

  //! Destroy ImuDriver object
  ~ImuDriver();

private:
  // ----------------------------------------------------------------------
  // Handler implementations for typed input ports
  // ----------------------------------------------------------------------

  //! Handler implementation for schedIn
  //!
  //! Rate group input
  void schedIn_handler(FwIndexType portNum, //!< The port number
                       U32 context          //!< The call order
                       ) override;

private:
  // ----------------------------------------------------------------------
  // Handler implementations for commands
  // ----------------------------------------------------------------------

  //! Handler implementation for command RESET
  //!
  //! Reset the IMU
  void RESET_cmdHandler(FwOpcodeType opCode, //!< The opcode
                        U32 cmdSeq           //!< The command sequence number
                        ) override;

private:
  U32 m_samples = 0;  //!< Samples taken
};

} // namespace Gnc

#endif
