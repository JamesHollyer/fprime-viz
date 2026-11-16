####
# Kestrel: a test F Prime project for the topology viewer.
# A 12U Earth-observation smallsat with simulated hardware; builds and runs on a laptop.
####
cmake_policy(SET CMP0048 NEW)
cmake_minimum_required(VERSION 3.26)
project(Kestrel VERSION 1.0.0 LANGUAGES C CXX)

if (NOT DEFINED FPRIME_FRAMEWORK_PATH)
    set(FPRIME_FRAMEWORK_PATH "${CMAKE_CURRENT_LIST_DIR}/../../upstream/fprime")
endif()
find_package(FPrime REQUIRED PATHS "${FPRIME_FRAMEWORK_PATH}")

include("${CMAKE_CURRENT_LIST_DIR}/project.cmake")
