import numpy as np

# Canalele de zgomot (operatori Kraus) si modelele de zgomot pentru diferite platforme hardware.

I2 = np.eye(2, dtype=complex)                       
X = np.array([[0, 1], [1, 0]], dtype=complex)       
Y = np.array([[0, -1j], [1j, 0]], dtype=complex)    
Z = np.array([[1, 0], [0, -1]], dtype=complex)      

def bit_flip(p):
    return [np.sqrt(1 - p) * I2, np.sqrt(p) * X]    

def phase_flip(p):
    return [np.sqrt(1 - p) * I2, np.sqrt(p) * Z]    

def depolarizing(p):
    return [np.sqrt(1 - p) * I2] + [np.sqrt(p / 3) * P for P in (X, Y, Z)]   

def amplitude_damping(g):                            
    return [np.array([[1, 0], [0, np.sqrt(1 - g)]], dtype=complex),   
            np.array([[0, np.sqrt(g)], [0, 0]], dtype=complex)]       

def phase_damping(l):                                
    return [np.array([[1, 0], [0, np.sqrt(1 - l)]], dtype=complex),
            np.array([[0, 0], [0, np.sqrt(l)]], dtype=complex)]

def idle_channels(t, T1, T2):                        
    chans = []
    if np.isfinite(T1):
        chans.append(amplitude_damping(1 - np.exp(-t / T1)))      
    inv_tphi = 1 / T2 - (1 / (2 * T1) if np.isfinite(T1) else 0)  
    if inv_tphi > 1e-12:
        chans.append(phase_damping(1 - np.exp(-2 * t * inv_tphi)))  
    return chans


class NoiseModel:
    def __init__(self, name="custom", p_x=0.0, p_z=0.0, p_depol_1q=0.0, p_depol_2q=0.0,
                 p_loss=0.0, T1=np.inf, T2=np.inf, t_1q=0.0, t_2q=0.0,
                 readout_error=0.0, over_rotation=0.0):
        self.name = name
        self.p_x, self.p_z = p_x, p_z                      
        self.p_depol_1q = p_depol_1q                       
        self.p_depol_2q = p_depol_2q                       
        self.p_loss = p_loss                               
        self.T1, self.T2 = T1, T2                          
        self.t_1q, self.t_2q = t_1q, t_2q                  
        self.readout_error = readout_error                 
        self.over_rotation = over_rotation                 
        assert T2 <= 2 * T1, "T2 > 2*T1 nu e fizic"

    @classmethod
    def task(cls, p):                                      
        return cls("task", p_x=p, p_z=p)

    @classmethod
    def transmon(cls):                                     
        return cls("transmon", p_depol_1q=1e-3, p_depol_2q=1e-2, T1=100e-6, T2=80e-6,
                   t_1q=30e-9, t_2q=250e-9, readout_error=0.02)

    @classmethod
    def trapped_ion(cls):                                  
        return cls("ion", p_depol_1q=1e-4, p_depol_2q=3e-3, T1=np.inf, T2=1.0,
                   t_1q=10e-6, t_2q=200e-6, readout_error=1e-3)

    @classmethod
    def photonic(cls):                                     
        return cls("photonic", p_loss=0.02, p_depol_2q=0.05, readout_error=0.05)

    @classmethod
    def neutral_atom(cls):                                 
        return cls("neutral_atom", p_depol_1q=5e-4, p_depol_2q=5e-3, p_loss=1e-3,
                   T1=10.0, T2=1e-2, t_1q=1e-6, t_2q=250e-9, readout_error=0.005)

    @classmethod
    def spin_qubit(cls):                                   
        return cls("spin", p_depol_1q=1e-3, p_depol_2q=1e-2, T1=1e-3, T2=2e-5,
                   t_1q=100e-9, t_2q=200e-9, readout_error=0.01)
