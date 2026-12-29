import { Car } from "../models/Car"
import { Evo6 } from "../models/Evo6"
import { Rx7 } from "../models/Rx7"
import { Savana } from "../models/Savana"
import { SilviaS13 } from "../models/SilviaS13"

export const Cars: Record<string, string> = {
    'evo_6': '/assets/evo_6',
    'rx_7': '/assets/rx_7',
    'savana': '/assets/savana',
    'silvia_s13': '/assets/silvia_s13',
}

export const CarsEntities: Record<string, typeof Car> = {
    'evo_6': Evo6,
    'rx_7': Rx7,
    'savana': Savana,
    'silvia_s13': SilviaS13,
}
