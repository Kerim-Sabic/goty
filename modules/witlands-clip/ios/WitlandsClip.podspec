Pod::Spec.new do |s|
  s.name = 'WitlandsClip'
  s.version = '1.0.0'
  s.summary = 'On-device Witlands score movies'
  s.author = 'Witlands'
  s.license = { :type => 'Proprietary' }
  s.homepage = 'https://witlands.app'
  s.platforms = { :ios => '16.4' }
  s.swift_version = '5.9'
  s.source = { :path => '.' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'AVFoundation', 'UIKit', 'CoreVideo'
  s.source_files = '**/*.swift'
  s.resource_bundles = { 'WitlandsClip_privacy' => ['PrivacyInfo.xcprivacy'] }
end
