// ======================================================================
// \title  XBandTransmitter.hpp
// \brief  hpp file for XBandTransmitter component implementation class
// ======================================================================

#ifndef Comms_XBandTransmitter_HPP
#define Comms_XBandTransmitter_HPP

#include "Comms/XBandTransmitterComponentAc.hpp"

namespace Comms {

class XBandTransmitter final : public XBandTransmitterComponentBase {

public:
  // ----------------------------------------------------------------------
  // Component construction and destruction
  // ----------------------------------------------------------------------

  //! Construct XBandTransmitter object
  XBandTransmitter(const char *const compName //!< The component name
  );

  //! Destroy XBandTransmitter object
  ~XBandTransmitter();

private:
  // ----------------------------------------------------------------------
  // Handler implementations for typed input ports
  // ----------------------------------------------------------------------

  //! Handler implementation for modeIn
  void modeIn_handler(FwIndexType portNum, //!< The port number
                      const Fsw::Mode &newMode,
                      const Fsw::Mode &previousMode) override;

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

  //! Handler implementation for command SET_POWER
  //!
  //! Set the transmit power
  void SET_POWER_cmdHandler(FwOpcodeType opCode, //!< The opcode
                            U32 cmdSeq, //!< The command sequence number
                            F32 dBm) override;

private:
  bool m_transmitting = false;  //!< On during downlink mode
  F32 m_powerDbm = 30.0f;       //!< Commanded transmit power
  F32 m_paTempC = 18.0f;        //!< Power amplifier temperature
  bool m_hot = false;           //!< Over temperature already reported
};

} // namespace Comms

#endif
