// ======================================================================
// \title  SBandRadio.cpp
// \brief  cpp file for SBandRadio component implementation class
// ======================================================================

#include "Comms/SBandRadio.hpp"

#include "Fw/Types/Assert.hpp"

namespace Comms {

// ----------------------------------------------------------------------
// Component construction and destruction
// ----------------------------------------------------------------------

SBandRadio ::SBandRadio(const char *const compName)
    : SBandRadioComponentBase(compName) {}

SBandRadio ::~SBandRadio() {}

Drv::SocketIpStatus SBandRadio ::configure(const char *const ipv4Address, U16 port, FwSizeType bufferSize) {
  this->m_bufferSize = bufferSize;
  return this->m_socket.configure(ipv4Address, port, SOCKET_SEND_TIMEOUT_SECONDS,
                                  SOCKET_SEND_TIMEOUT_MICROSECONDS);
}

// ----------------------------------------------------------------------
// Drv::SocketComponentHelper interface
// ----------------------------------------------------------------------

Drv::IpSocket &SBandRadio ::getSocketHandler() { return this->m_socket; }

Fw::Buffer SBandRadio ::getBuffer() { return this->allocate_out(0, this->m_bufferSize); }

void SBandRadio ::sendBuffer(Fw::Buffer buffer, Drv::SocketIpStatus status) {
  FW_ASSERT((status != Drv::SOCK_SUCCESS) || (buffer.getData() != nullptr));
  Drv::ByteStreamStatus recvStatus = Drv::ByteStreamStatus::OTHER_ERROR;
  if (status == Drv::SOCK_SUCCESS) {
    recvStatus = Drv::ByteStreamStatus::OP_OK;
  } else if (status == Drv::SOCK_NO_DATA_AVAILABLE) {
    recvStatus = Drv::ByteStreamStatus::RECV_NO_DATA;
  }
  if (status != Drv::SOCK_SUCCESS && status != Drv::SOCK_NO_DATA_AVAILABLE && this->m_locked) {
    // The link dropped
    this->m_locked = false;
    this->linkStatusOut_out(0, false, -130.0f);
  }
  this->recv_out(0, buffer, recvStatus);
}

void SBandRadio ::connected() {
  this->m_locked = true;
  if (this->isConnected_ready_OutputPort(0)) {
    this->ready_out(0);
  }
  // Simulated received signal strength for a locked link
  this->linkStatusOut_out(0, true, -92.5f);
  this->tlmWrite_RssiDbm(-92.5f);
}

// ----------------------------------------------------------------------
// Handler implementations for typed input ports
// ----------------------------------------------------------------------

void SBandRadio ::recvReturnIn_handler(FwIndexType portNum, Fw::Buffer &fwBuffer) {
  this->deallocate_out(0, fwBuffer);
}

Drv::ByteStreamStatus SBandRadio ::send_handler(FwIndexType portNum, Fw::Buffer &sendBuffer) {
  const Drv::SocketIpStatus status = this->send(sendBuffer.getData(), sendBuffer.getSize());
  switch (status) {
    case Drv::SOCK_INTERRUPTED_TRY_AGAIN:
      return Drv::ByteStreamStatus::SEND_RETRY;
    case Drv::SOCK_SUCCESS:
      return Drv::ByteStreamStatus::OP_OK;
    default:
      return Drv::ByteStreamStatus::OTHER_ERROR;
  }
}

} // namespace Comms
