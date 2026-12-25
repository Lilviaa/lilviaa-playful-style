from pydantic import BaseModel, Field
from typing import Optional, List


class FreebiesSettingsResponse(BaseModel):
    enabled: bool = False
    eligible_category_id: Optional[str] = None
    eligible_category_slug: str = ""
    eligible_category_name: str = ""
    required_quantity: int = 2
    reward_category_id: Optional[str] = None
    reward_category_slug: str = "freebies"
    reward_category_name: str = "Freebies"
    reward_quantity: int = 1
    allow_duplicate_freebies: bool = True
    updated_at: Optional[str] = None


class FreebiesSettingsUpdate(BaseModel):
    enabled: bool
    eligible_category_id: Optional[str] = None
    eligible_category_slug: Optional[str] = None
    allow_duplicate_freebies: Optional[bool] = None


class ValidateCartItemInput(BaseModel):
    product_variant_id: str
    quantity: int = Field(..., ge=0)


class ValidateFreebieItemInput(BaseModel):
    id: Optional[str] = None
    product_variant_id: str
    quantity: int = Field(1, ge=1)


class ValidateFreebiesRequest(BaseModel):
    items: List[ValidateCartItemInput] = []
    freebie_items: List[ValidateFreebieItemInput] = []


class ValidatedFreebieItem(BaseModel):
    id: Optional[str] = None
    product_variant_id: str
    quantity: int
    unit_price: float = 0.0
    reason: Optional[str] = None


class ValidateFreebiesResponse(BaseModel):
    enabled: bool
    eligible_quantity: int
    allowed_freebies: int
    selected_freebies_quantity: int
    remaining_freebies: int
    valid_freebie_items: List[ValidatedFreebieItem]
    removed_freebie_items: List[ValidatedFreebieItem]
    message: Optional[str] = None
