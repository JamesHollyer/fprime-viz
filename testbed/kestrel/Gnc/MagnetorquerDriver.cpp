// ======================================================================
// \title  MagnetorquerDriver.cpp
// \brief  cpp file for MagnetorquerDriver component implementation class
// ======================================================================

#include "Gnc/MagnetorquerDriver.hpp"

#include <cmath>

namespace Gnc {

// ----------------------------------------------------------------------
// Component construction and destruction
// ----------------------------------------------------------------------

MagnetorquerDriver ::MagnetorquerDriver(const char *const compName)
    : MagnetorquerDriverComponentBase(compName) {}

MagnetorquerDriver ::~MagnetorquerDriver() {}

// ----------------------------------------------------------------------
// Handler implementations for typed input ports
// ----------------------------------------------------------------------

void MagnetorquerDriver ::dipoleIn_handler(FwIndexType portNum, F32 dipoleAm2) {
  this->m_dipole[portNum] = dipoleAm2;
}

} // namespace Gnc
