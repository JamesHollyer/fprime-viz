// ======================================================================
// \title  ImageCompressor.cpp
// \brief  cpp file for ImageCompressor component implementation class
// ======================================================================

#include "Payload/ImageCompressor.hpp"

#include <cmath>

namespace Payload {

// ----------------------------------------------------------------------
// Component construction and destruction
// ----------------------------------------------------------------------

ImageCompressor ::ImageCompressor(const char *const compName)
    : ImageCompressorComponentBase(compName) {}

ImageCompressor ::~ImageCompressor() {}

// ----------------------------------------------------------------------
// Handler implementations for typed input ports
// ----------------------------------------------------------------------

void ImageCompressor ::frameIn_handler(FwIndexType portNum,
                                       Fw::Buffer &fwBuffer) {
  // "Compress" by keeping every fourth byte, then store the result as a data product
  const FwSizeType rawSize = fwBuffer.getSize();
  const FwSizeType outSize = rawSize / 4;
  U8 compressed[512];
  const FwSizeType kept = (outSize < sizeof(compressed)) ? outSize : sizeof(compressed);
  for (FwSizeType i = 0; i < kept; i++) {
    compressed[i] = fwBuffer.getData()[i * 4];
  }
  DpContainer container;
  const FwSizeType dpSize = SIZE_OF_ImageData_RECORD(kept);
  if (this->dpGet_Image(dpSize, container) == Fw::Success::SUCCESS) {
    if (container.serializeRecord_ImageData(compressed, kept) == Fw::FW_SERIALIZE_OK) {
      this->dpSend(container);
    }
  }
  if (kept > 0) {
    this->tlmWrite_CompressionRatio(static_cast<F32>(rawSize) / static_cast<F32>(kept));
  }
  this->deallocate_out(0, fwBuffer);
}

void ImageCompressor ::pingIn_handler(FwIndexType portNum, U32 key) {
  this->pingOut_out(0, key);
}

// ----------------------------------------------------------------------
// Handler implementations for data products
// ----------------------------------------------------------------------

void ImageCompressor ::dpRecv_Image_handler(DpContainer &container,
                                            Fw::Success::T status) {
  // Containers are requested synchronously; nothing arrives here
  (void)container;
  (void)status;
}

} // namespace Payload
