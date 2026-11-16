// ======================================================================
// \title  ReactionWheel.hpp
// \brief  hpp file for ReactionWheel component implementation class
// ======================================================================

#ifndef Gnc_ReactionWheel_HPP
#define Gnc_ReactionWheel_HPP

#include "Gnc/ReactionWheelComponentAc.hpp"

namespace Gnc {

class ReactionWheel final : public ReactionWheelComponentBase {

public:
  // ----------------------------------------------------------------------
  // Component construction and destruction
  // ----------------------------------------------------------------------

  //! Construct ReactionWheel object
  ReactionWheel(const char *const compName //!< The component name
  );

  //! Destroy ReactionWheel object
  ~ReactionWheel();

private:
  // ----------------------------------------------------------------------
  // Handler implementations for typed input ports
  // ----------------------------------------------------------------------

  //! Handler implementation for torqueIn
  //!
  //! Torque command
  void torqueIn_handler(FwIndexType portNum, //!< The port number
                        F32 torqueNm) override;

private:
  F32 m_rpm = 1500.0f;      //!< Wheel speed; wheels are biased away from zero
  bool m_saturated = false; //!< Saturation already reported
  U32 m_ticks = 0;          //!< Torque commands received
};

} // namespace Gnc

#endif
