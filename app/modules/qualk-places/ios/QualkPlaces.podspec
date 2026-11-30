Pod::Spec.new do |s|
  s.name           = 'QualkPlaces'
  s.version        = '1.0.0'
  s.summary        = 'Landmarks near a point from Apple Maps, for naming generated stops.'
  s.description    = 'Wraps MKLocalPointsOfInterestRequest for QuizWalk.'
  s.license        = 'UNLICENSED'
  s.author         = 'QuizWalk'
  s.homepage       = 'https://qualk.dk'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = "**/*.{h,m,swift}"
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
