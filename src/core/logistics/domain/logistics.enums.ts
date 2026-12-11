export enum ShipmentClass { SMALL_PARCEL='small_parcel', PRODUCE='produce', PERISHABLE='perishable', BULK='bulk', HEAVY='heavy' }
export enum VehicleClass { MOTORCYCLE='motorcycle', CAR='car', PICKUP='pickup', VAN='van', REFRIGERATED_VAN='refrigerated_van', TRUCK='truck', REFRIGERATED_TRUCK='refrigerated_truck', TRACTOR_TRAILER='tractor_trailer' }
export enum LogisticsRequestStatus { READY='ready', ASSIGNED='assigned', IN_TRANSIT='in_transit', DELIVERED='delivered', CANCELLED='cancelled' }
export enum LogisticsTripStatus { PLANNED='planned', ACCEPTED='accepted', LOADING='loading', IN_TRANSIT='in_transit', DELIVERED='delivered', CANCELLED='cancelled' }
export enum LogisticsDriverStatus { ACTIVE='active', INACTIVE='inactive', SUSPENDED='suspended' }

export enum LogisticsAllocationBasis { CUSTOMER_FARE='customer_fare', WEIGHT='weight', VOLUME='volume' }
