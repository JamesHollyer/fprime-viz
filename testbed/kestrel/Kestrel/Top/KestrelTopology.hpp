// ======================================================================
// \title  KestrelTopology.hpp
// \brief  Set-up and tear-down of the Kestrel topology
// ======================================================================
#ifndef KESTREL_KESTRELTOPOLOGY_HPP
#define KESTREL_KESTRELTOPOLOGY_HPP

#include <Kestrel/Top/KestrelTopologyDefs.hpp>

namespace Kestrel {

//! Initialise, connect, configure and start every component
void setupTopology(const TopologyState& state);

//! Stop and tear down every component
void teardownTopology(const TopologyState& state);

//! Run the base cycle that drives the rate groups; blocks until stopRateGroups is called
void startRateGroups(const Fw::TimeInterval& interval);

//! Stop the base cycle
void stopRateGroups();

}  // namespace Kestrel

#endif
