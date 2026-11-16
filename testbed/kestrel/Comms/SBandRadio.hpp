// ======================================================================
// \title  SBandRadio.hpp
// \brief  hpp file for SBandRadio component implementation class
//
// Simulated S-band transceiver. The RF link is stood in for by a TCP
// connection to the ground system, so the ground data system can command
// the spacecraft and receive its telemetry on a laptop.
// ======================================================================

#ifndef Comms_SBandRadio_HPP
#define Comms_SBandRadio_HPP

#include <Drv/Ip/IpSocket.hpp>
#include <Drv/Ip/SocketComponentHelper.hpp>
#include <Drv/Ip/TcpClientSocket.hpp>

#include "Comms/SBandRadioComponentAc.hpp"

namespace Comms {

class SBandRadio final : public SBandRadioComponentBase, public Drv::SocketComponentHelper {
public:
  // ----------------------------------------------------------------------
  // Component construction and destruction
  // ----------------------------------------------------------------------

  //! Construct SBandRadio object
  SBandRadio(const char *const compName //!< The component name
  );

  //! Destroy SBandRadio object
  ~SBandRadio();

  //! Set the ground station address standing in for the RF link.
  //! The address must be a dotted-quad IPv4 address.
  Drv::SocketIpStatus configure(const char *const ipv4Address, U16 port, FwSizeType bufferSize = 1024);

protected:
  // ----------------------------------------------------------------------
  // Drv::SocketComponentHelper interface
  // ----------------------------------------------------------------------

  //! The socket carrying the link
  Drv::IpSocket &getSocketHandler() override;

  //! A buffer for received data
  Fw::Buffer getBuffer() override;

  //! Pass received data to the framing stack
  void sendBuffer(Fw::Buffer buffer, Drv::SocketIpStatus status) override;

  //! Called when the link comes up
  void connected() override;

private:
  // ----------------------------------------------------------------------
  // Handler implementations for typed input ports
  // ----------------------------------------------------------------------

  //! Handler implementation for recvReturnIn
  //!
  //! Port receiving back ownership of data sent out on $recv port
  void recvReturnIn_handler(FwIndexType portNum, //!< The port number
                            Fw::Buffer &fwBuffer //!< The buffer
                            ) override;

  //! Handler implementation for send
  //!
  //! Invoke this port to send data out the driver
  Drv::ByteStreamStatus send_handler(FwIndexType portNum,   //!< The port number
                                     Fw::Buffer &sendBuffer //!< Data to send
                                     ) override;

private:
  Drv::TcpClientSocket m_socket;   //!< Socket standing in for the RF link
  FwSizeType m_bufferSize = 1024;  //!< Size of each receive buffer
  bool m_locked = false;           //!< Link is up
};

} // namespace Comms

#endif
