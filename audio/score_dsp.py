"""Mastering for two exact Witlands stereo mixes. No source separation."""
from pathlib import Path
import sys
import hashlib
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfiltfilt

FS = 48000
SOURCES = {
    'meridian':'a9fce4b28c9ad720352998feb1ae147a9317763fce2b272dc6f1b8192d1a6a4c',
    'frostveil':'568408af28782df2c0f260975a73cf5ca94ea5ac344d29c902952ef88617ee08',
}

def master(key, filename):
    if hashlib.sha256(Path(filename).read_bytes()).hexdigest() != SOURCES[key]:
        raise ValueError(f'{key} requires a listening review for this new mix')
    rate, pcm = wavfile.read(filename)
    if rate != FS or pcm.dtype != np.int16 or pcm.shape[1:] != (2,):
        raise ValueError('Expected the stereo 48 kHz PCM master')
    return pcm.astype(np.float64) / 32768

def frostveil(x):
    return sosfiltfilt(butter(2, 5, 'highpass', fs=FS, output='sos'), x, axis=0,
                       padtype='odd', padlen=min(len(x)-1, 3*FS))

def meridian(x, depth=108):
    """Reduce inter-channel phase error in the two narrow cancelling bands.
    R leads L by a negative phase in the cross spectrum. Move both equally,
    leaving the tonal balance of each channel and the room above 1.05 kHz intact.
    """
    pad = min(len(x)-1, FS)
    pair = np.pad(x, ((pad,pad),(0,0)), mode='reflect')
    h = np.fft.rfft(pair, axis=0)
    f = np.fft.rfftfreq(len(pair), 1/FS)
    def bell(left, low, high, right):
        # Flat passband with cosine shoulders, zero at DC and Nyquist.
        t = np.minimum((f-left)/(low-left), (right-f)/(right-high))
        return .5 - .5*np.cos(np.pi*np.clip(t, 0, 1))
    angle = depth*bell(411,478,501,521) + depth*.79*bell(948,979,1005,1041)
    turn = np.exp(.5j*np.deg2rad(angle))
    h[:,0] *= turn.conjugate()
    h[:,1] *= turn
    return np.fft.irfft(h, n=len(pair), axis=0)[pad:-pad]

def process(key, source, destination):
    x = master(key, source)
    y = {'meridian':meridian, 'frostveil':frostveil}[key](x)
    if x.shape != y.shape or not np.isfinite(y).all() or abs(y).max()>=1:
        raise ValueError(f'{key} unsafe output')
    wavfile.write(destination, FS, y.astype(np.float32))

if __name__ == '__main__':
    process(*sys.argv[1:])
