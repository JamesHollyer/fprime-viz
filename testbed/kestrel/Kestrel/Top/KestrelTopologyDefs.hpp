// ======================================================================
// \title  KestrelTopologyDefs.hpp
// \brief  Definitions the generated topology code needs from the project
// ======================================================================
#ifndef KESTREL_KESTRELTOPOLOGYDEFS_HPP
#define KESTREL_KESTRELTOPOLOGYDEFS_HPP

#include "Fw/Types/MemAllocator.hpp"
#include "Kestrel/Top/FppConstantsAc.hpp"
#include "Svc/Subtopologies/CdhCore/PingEntries.hpp"
#include "Svc/Subtopologies/CdhCore/SubtopologyTopologyDefs.hpp"
#include "Svc/Subtopologies/ComCcsds/PingEntries.hpp"
#include "Svc/Subtopologies/ComCcsds/SubtopologyTopologyDefs.hpp"
#include "Svc/Subtopologies/DataProducts/PingEntries.hpp"
#include "Svc/Subtopologies/DataProducts/SubtopologyTopologyDefs.hpp"
#include "Svc/Subtopologies/FileHandling/PingEntries.hpp"
#include "Svc/Subtopologies/FileHandling/SubtopologyTopologyDefs.hpp"

// Health monitoring: how many missed pings raise a warning and then a fatal event,
// for every Kestrel component that answers pings.
#define KESTREL_PING_ENTRY(instance, warn, fatal) \
    struct instance {                             \
        enum { WARN = warn, FATAL = fatal };      \
    }

namespace PingEntries {
// GNC subsystem
KESTREL_PING_ENTRY(Gnc_gncRateGroup, 3, 5);
KESTREL_PING_ENTRY(Gnc_starTracker, 3, 5);
KESTREL_PING_ENTRY(Gnc_gps, 3, 5);
KESTREL_PING_ENTRY(Gnc_attitudeEstimator, 3, 5);
KESTREL_PING_ENTRY(Gnc_orbitPropagator, 3, 5);
KESTREL_PING_ENTRY(Gnc_guidance, 3, 5);
KESTREL_PING_ENTRY(Gnc_attitudeController, 3, 5);
KESTREL_PING_ENTRY(Gnc_momentumManager, 3, 5);
// Power subsystem
KESTREL_PING_ENTRY(Eps_powerManager, 3, 5);
// Deployment
KESTREL_PING_ENTRY(Kestrel_rg1Hz, 3, 5);
KESTREL_PING_ENTRY(Kestrel_rgSlow, 3, 5);
KESTREL_PING_ENTRY(Kestrel_cmdSeq, 3, 5);
KESTREL_PING_ENTRY(Kestrel_safingSeq, 3, 5);
KESTREL_PING_ENTRY(Kestrel_modeManager, 3, 5);
KESTREL_PING_ENTRY(Kestrel_faultMonitor, 3, 5);
KESTREL_PING_ENTRY(Kestrel_thermalController, 3, 5);
KESTREL_PING_ENTRY(Kestrel_imager, 3, 5);
KESTREL_PING_ENTRY(Kestrel_imageCompressor, 3, 5);
KESTREL_PING_ENTRY(Kestrel_payloadManager, 3, 5);
KESTREL_PING_ENTRY(Kestrel_xband, 3, 5);
KESTREL_PING_ENTRY(Kestrel_linkManager, 3, 5);
}  // namespace PingEntries

namespace Kestrel {

//! Allocator used for buffers set up at start-up
extern Fw::MemAllocator& memAllocator;

//! State handed to the generated topology functions
struct TopologyState {
    const char* hostname;                         //!< Ground station address standing in for the S-band link
    U16 port;                                     //!< Ground station port
    CdhCore::SubtopologyState cdhCore;            //!< Subtopology state for CdhCore
    ComCcsds::SubtopologyState comCcsds;          //!< Subtopology state for ComCcsds
    DataProducts::SubtopologyState dataProducts;  //!< Subtopology state for DataProducts
    FileHandling::SubtopologyState fileHandling;  //!< Subtopology state for FileHandling
};

namespace PingEntries = ::PingEntries;

}  // namespace Kestrel

#endif
