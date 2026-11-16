// ======================================================================
// \title  PayloadManager.hpp
// \brief  hpp file for PayloadManager component implementation class
// ======================================================================

#ifndef Payload_PayloadManager_HPP
#define Payload_PayloadManager_HPP

#include "Payload/PayloadManagerComponentAc.hpp"

namespace Payload {

class PayloadManager final : public PayloadManagerComponentBase {

public:
  // ----------------------------------------------------------------------
  // Component construction and destruction
  // ----------------------------------------------------------------------

  //! Construct PayloadManager object
  PayloadManager(const char *const compName //!< The component name
  );

  //! Destroy PayloadManager object
  ~PayloadManager();

private:
  // ----------------------------------------------------------------------
  // Handler implementations for typed input ports
  // ----------------------------------------------------------------------

  //! Handler implementation for attitudeIn
  //!
  //! Attitude, used to confirm pointing before capture
  void attitudeIn_handler(FwIndexType portNum, //!< The port number
                          F64 q0, F64 q1, F64 q2, F64 q3, F32 rateX, F32 rateY,
                          F32 rateZ, bool converged) override;

  //! Handler implementation for modeIn
  void modeIn_handler(FwIndexType portNum, //!< The port number
                      const Fsw::Mode &newMode,
                      const Fsw::Mode &previousMode) override;

  //! Handler implementation for orbitIn
  //!
  //! Orbit state, used to schedule passes over targets
  void orbitIn_handler(FwIndexType portNum, //!< The port number
                       F64 posX, F64 posY, F64 posZ, F64 velX, F64 velY,
                       F64 velZ, bool inEclipse) override;

  //! Handler implementation for pingIn
  //!
  //! Ping input from the health monitor
  void pingIn_handler(FwIndexType portNum, //!< The port number
                      U32 key              //!< Value to return to pinger
                      ) override;

  //! Handler implementation for powerStateIn
  void powerStateIn_handler(FwIndexType portNum, //!< The port number
                            F32 stateOfCharge, F32 marginW,
                            bool inEclipse) override;

  //! Handler implementation for schedIn
  void schedIn_handler(FwIndexType portNum, //!< The port number
                       U32 context          //!< The call order
                       ) override;

private:
  // ----------------------------------------------------------------------
  // Handler implementations for commands
  // ----------------------------------------------------------------------

  //! Handler implementation for command CAPTURE_NOW
  //!
  //! Take an image now
  void CAPTURE_NOW_cmdHandler(FwOpcodeType opCode, //!< The opcode
                              U32 cmdSeq, //!< The command sequence number
                              U32 exposureMs) override;

private:
  //! Ask the imager for one frame
  void capture(U32 exposureMs);

  Fsw::Mode m_mode = Fsw::Mode::SAFE;  //!< Mission mode
  U32 m_ticks = 0;       //!< Seconds since boot
  U32 m_imageId = 0;     //!< Next image id
  U32 m_targetId = 0;    //!< Next target id
  U16 m_images = 0;      //!< Images taken this pass
  bool m_powerOk = true; //!< Power budget allows imaging
};

} // namespace Payload

#endif
