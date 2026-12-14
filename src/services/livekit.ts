/**
 * Audio constraints configuration for low-bandwidth rural voice clarity in Payal (HAL)
 */
export function getRecommendedAudioPublishOptions() {
  return {
    autoGainControl: true,
    echoCancellation: true,
    noiseSuppression: true,
  };
}
