// ======================================================================
// \title  Imager.hpp
// \brief  hpp file for Imager component implementation class
// ======================================================================

#ifndef Payload_Imager_HPP
#define Payload_Imager_HPP

#include "Payload/ImagerComponentAc.hpp"

namespace Payload {

class Imager final : public ImagerComponentBase {

public:
  // ----------------------------------------------------------------------
  // Component construction and destruction
  // ----------------------------------------------------------------------

  //! Construct Imager object
  Imager(const char *const compName //!< The component name
  );

  //! Destroy Imager object
  ~Imager();

private:
  // ----------------------------------------------------------------------
  // Handler implementations for typed input ports
  // ----------------------------------------------------------------------

  //! Handler implementation for captureIn
  //!
  //! Capture request from the payload manager
  void captureIn_handler(FwIndexType portNum, //!< The port number
                         U32 exposureMs, U32 imageId) override;

  //! Handler implementation for pingIn
  //!
  //! Ping input from the health monitor
  void pingIn_handler(FwIndexType portNum, //!< The port number
                      U32 key              //!< Value to return to pinger
                      ) override;

private:
  U32 m_frames = 0;  //!< Frames captured
};

} // namespace Payload

#endif
