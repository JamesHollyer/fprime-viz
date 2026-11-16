# Project configuration overrides come first so every later module sees them
add_fprime_subdirectory("${CMAKE_CURRENT_LIST_DIR}/config/")

# Subsystems
add_fprime_subdirectory("${CMAKE_CURRENT_LIST_DIR}/Fsw/")
add_fprime_subdirectory("${CMAKE_CURRENT_LIST_DIR}/Gnc/")
add_fprime_subdirectory("${CMAKE_CURRENT_LIST_DIR}/Eps/")
add_fprime_subdirectory("${CMAKE_CURRENT_LIST_DIR}/Thermal/")
add_fprime_subdirectory("${CMAKE_CURRENT_LIST_DIR}/Payload/")
add_fprime_subdirectory("${CMAKE_CURRENT_LIST_DIR}/Comms/")

# Deployment
add_fprime_subdirectory("${CMAKE_CURRENT_LIST_DIR}/Kestrel/")
