// ======================================================================
// \title  ImageCompressor.hpp
// \brief  hpp file for ImageCompressor component implementation class
// ======================================================================

#ifndef Payload_ImageCompressor_HPP
#define Payload_ImageCompressor_HPP

#include "Payload/ImageCompressorComponentAc.hpp"

namespace Payload {

class ImageCompressor final : public ImageCompressorComponentBase {

public:
  // ----------------------------------------------------------------------
  // Component construction and destruction
  // ----------------------------------------------------------------------

  //! Construct ImageCompressor object
  ImageCompressor(const char *const compName //!< The component name
  );

  //! Destroy ImageCompressor object
  ~ImageCompressor();

private:
  // ----------------------------------------------------------------------
  // Handler implementations for typed input ports
  // ----------------------------------------------------------------------

  //! Handler implementation for frameIn
  void frameIn_handler(FwIndexType portNum, //!< The port number
                       Fw::Buffer &fwBuffer //!< The buffer
                       ) override;

  //! Handler implementation for pingIn
  //!
  //! Ping input from the health monitor
  void pingIn_handler(FwIndexType portNum, //!< The port number
                      U32 key              //!< Value to return to pinger
                      ) override;

private:
  // ----------------------------------------------------------------------
  // Handler implementations for data products
  // ----------------------------------------------------------------------

  //! Receive a container of type Image
  void dpRecv_Image_handler(DpContainer &container, //!< The container
                            Fw::Success::T status   //!< The container status
                            ) override;
};

} // namespace Payload

#endif
