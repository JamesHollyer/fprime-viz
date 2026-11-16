// ======================================================================
// \title  MagnetorquerDriver.hpp
// \brief  hpp file for MagnetorquerDriver component implementation class
// ======================================================================

#ifndef Gnc_MagnetorquerDriver_HPP
#define Gnc_MagnetorquerDriver_HPP

#include "Gnc/MagnetorquerDriverComponentAc.hpp"

namespace Gnc {

class MagnetorquerDriver final : public MagnetorquerDriverComponentBase {

public:
  // ----------------------------------------------------------------------
  // Component construction and destruction
  // ----------------------------------------------------------------------

  //! Construct MagnetorquerDriver object
  MagnetorquerDriver(const char *const compName //!< The component name
  );

  //! Destroy MagnetorquerDriver object
  ~MagnetorquerDriver();

private:
  // ----------------------------------------------------------------------
  // Handler implementations for typed input ports
  // ----------------------------------------------------------------------

  //! Handler implementation for dipoleIn
  //!
  //! Dipole command per axis
  void dipoleIn_handler(FwIndexType portNum, //!< The port number
                        F32 dipoleAm2) override;

private:
  F32 m_dipole[3] = {0.0f, 0.0f, 0.0f};  //!< Last commanded dipole per axis
};

} // namespace Gnc

#endif
