import React, { useState, useEffect } from 'react';
import { API_BASE_URL } from '../../../config/api';
import { useUserSocket } from '../../../components/context/UserSocketContext';
import './RequestPickup.css';

const RequestPickup = ({ onSuccess }) => {
  const { fetchUserData, addToast } = useUserSocket();
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [formData, setFormData] = useState({
    address: '',
    scrapType: '',
    quantity: '',
    preferredDate: new Date(Date.now() + 19800000).toISOString().split('T')[0],
    preferredTime: '',
    notes: '',
  });

  async function saveAddress() {
    try {
      const address = formData.address.trim();
      if (!address) throw Error('Enter your address before saving.');
      if (savedAddresses.some((a) => a.address === address))
        throw Error('Already saved. Choose this address above.');
      const response = await fetch(API_BASE_URL + '/api/users/addresses', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + localStorage.userToken,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ label: 'Address ' + (savedAddresses.length + 1), address }),
      });
      if (!response.ok) throw Error('Could not save the address. Please retry.');
      setSavedAddresses(await response.json());
      setErrorMsg('');
      addToast({
        type: 'success',
        title: 'Address saved',
        message: 'Choose it on your next pickup.',
      });
    } catch (e) {
      setErrorMsg(e.message);
    }
  }
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createdPickup, setCreatedPickup] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    const loadAddresses = async () => {
      const token = localStorage.getItem('userToken');
      if (!token) return;
      try {
        const res = await fetch(`${API_BASE_URL}/api/users/addresses`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const list = await res.json();
          setSavedAddresses(list);
          const def = list.find((a) => a.isDefault) || list[0];
          if (def) {
            setFormData((prev) => ({ ...prev, address: prev.address || def.address }));
          }
        }
      } catch {
        // Ignore optional saved addresses fetch error
      }
    };
    loadAddresses();
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (
      !formData.address.trim() ||
      !formData.scrapType ||
      !formData.quantity ||
      !formData.preferredDate ||
      !formData.preferredTime
    ) {
      setErrorMsg('Please fill in all required pickup details.');
      return;
    }

    setIsSubmitting(true);
    try {
      const token = localStorage.getItem('userToken');
      if (!token) throw new Error('Authentication required. Please login again.');

      const res = await fetch(`${API_BASE_URL}/api/users/schedule-pickup`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(formData),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'Failed to schedule pickup');
      }

      setCreatedPickup(data.pickup);
      await fetchUserData();
      addToast({
        type: 'success',
        title: 'Pickup Scheduled!',
        message: 'Notifying nearby available riders in real time.',
      });
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="request-pickup-container">
      <div className="request-pickup-header">
        <h2>Schedule Recyclable Pickup</h2>
        <p>Book a doorstep collection and track your assigned Eco-Saathi rider live.</p>
      </div>

      {errorMsg && (
        <div className="notification error">
          <i className="fas fa-exclamation-circle" />
          <p>{errorMsg}</p>
        </div>
      )}

      {createdPickup ? (
        <div className="success-message">
          <i className="fas fa-check-circle" />
          <h3>Pickup Request Submitted!</h3>
          <p>
            Request <strong>#{createdPickup._id.slice(-6).toUpperCase()}</strong> is now{' '}
            <strong>PENDING</strong> and nearby riders have been notified.
          </p>
          <div className="success-actions">
            {onSuccess && (
              <button type="button" className="new-request-button" onClick={onSuccess}>
                <i className="fas fa-satellite-dish" /> Track Live Status
              </button>
            )}
            <button
              type="button"
              className="secondary-btn"
              onClick={() => {
                setCreatedPickup(null);
                setFormData((prev) => ({
                  ...prev,
                  scrapType: '',
                  quantity: '',
                  preferredTime: '',
                  notes: '',
                }));
              }}
            >
              Schedule Another Pickup
            </button>
          </div>
        </div>
      ) : (
        <form className="request-pickup-form" onSubmit={handleSubmit}>
          {savedAddresses.length > 0 && (
            <div className="saved-address-chips">
              <span className="chips-label">Saved Addresses:</span>
              {savedAddresses.map((addr) => (
                <button
                  key={addr._id}
                  type="button"
                  className={`address-chip ${formData.address === addr.address ? 'active' : ''}`}
                  onClick={() =>
                    setFormData((prev) => ({
                      ...prev,
                      coordinates: undefined,
                      address: addr.address,
                    }))
                  }
                >
                  <i className="fas fa-map-pin" /> {addr.label}
                </button>
              ))}
            </div>
          )}

          <div className="form-group">
            <button
              type="button"
              className="pin"
              onClick={() =>
                navigator.geolocation
                  ? navigator.geolocation.getCurrentPosition(
                      ({ coords }) =>
                        setFormData((prev) => ({
                          ...prev,
                          coordinates: { lat: coords.latitude, lng: coords.longitude },
                        })),
                      () => setErrorMsg('Location unavailable. Enter your address instead.'),
                    )
                  : setErrorMsg('Enter your address instead.')
              }
            >
              {formData.coordinates
                ? 'Current location attached - Nearby riders only'
                : 'Use my location for nearby matching'}
            </button>
            {formData.coordinates && (
              <button
                type="button"
                onClick={() => setFormData({ ...formData, coordinates: undefined })}
              >
                Remove pin
              </button>
            )}
            <button type="button" className="pin" onClick={saveAddress}>
              Save address
            </button>
            <label htmlFor="address">Pickup Address *</label>
            <textarea
              id="address"
              name="address"
              value={formData.address}
              onChange={handleChange}
              placeholder="House/Flat No., Street, Landmark, City, PIN"
              required
            />
          </div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="scrapType">Waste Category *</label>
              <select
                id="scrapType"
                name="scrapType"
                value={formData.scrapType}
                onChange={handleChange}
                required
              >
                <option value="">Select category</option>
                <option value="paper">Paper & Cardboard (₹14/kg)</option>
                <option value="plastic">Plastic (₹18/kg)</option>
                <option value="metal">Metal (₹35/kg)</option>
                <option value="electronics">Electronics / E-Waste (₹45/kg)</option>
                <option value="glass">Glass (₹8/kg)</option>
                <option value="textiles">Textiles (₹12/kg)</option>
                <option value="rubber">Rubber (₹15/kg)</option>
                <option value="wood">Wood (₹10/kg)</option>
                <option value="mixed">Mixed Recyclables (₹12/kg)</option>
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="quantity">Estimated Weight *</label>
              <select
                id="quantity"
                name="quantity"
                value={formData.quantity}
                onChange={handleChange}
                required
              >
                <option value="">Select weight range</option>
                <option value="Small (1-5 kg)">Small (1-5 kg)</option>
                <option value="Medium (6-15 kg)">Medium (6-15 kg)</option>
                <option value="Large (16-30 kg)">Large (16-30 kg)</option>
                <option value="Bulk (30+ kg)">Bulk (30+ kg)</option>
              </select>
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="preferredDate">Preferred Date *</label>
              <input
                type="date"
                id="preferredDate"
                name="preferredDate"
                value={formData.preferredDate}
                onChange={handleChange}
                required
                min={new Date(Date.now() + 19800000).toISOString().split('T')[0]}
              />
            </div>

            <div className="form-group">
              <label htmlFor="preferredTime">Preferred Time Slot *</label>
              <select
                id="preferredTime"
                name="preferredTime"
                value={formData.preferredTime}
                onChange={handleChange}
                required
              >
                <option value="">Select time slot</option>
                <option value="Morning (9 AM - 12 PM)">Morning (9 AM - 12 PM)</option>
                <option value="Afternoon (12 PM - 3 PM)">Afternoon (12 PM - 3 PM)</option>
                <option value="Evening (3 PM - 6 PM)">Evening (3 PM - 6 PM)</option>
              </select>
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="notes">Additional Notes</label>
            <textarea
              id="notes"
              name="notes"
              value={formData.notes}
              onChange={handleChange}
              placeholder="Gate code, floor number, or special instructions"
            />
          </div>

          <button type="submit" className="submit-button" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <i className="fas fa-spinner fa-spin" /> Scheduling Pickup...
              </>
            ) : (
              <>
                <i className="fas fa-truck" /> Schedule Pickup
              </>
            )}
          </button>
        </form>
      )}
    </div>
  );
};

export default RequestPickup;
